import 'server-only';
import { q, one } from './db';
import { notify, adminIds } from './server';
import { render } from './notifCatalog';

const TZ = `'Asia/Jerusalem'`;
const fmt = (d) => new Date(d).toLocaleString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const fmtD = (d) => new Date(d).toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit' });

// נמענים לפי בחירה: העובד, המנהל הישיר שלו, מנהלי המערכת
async function who(c, subject, admins) {
  const r = c.recipients || [];
  const ids = [];
  if (subject && r.includes('employee')) ids.push(subject.id);
  if (subject?.manager_id && r.includes('manager')) ids.push(subject.manager_id);
  if (r.includes('admins')) ids.push(...admins);
  return ids;
}

// חישוב ההתראות לכל טריגר: מחזיר [{ subject, vars, link }]
async function evaluate(c, today) {
  const p = Number(c.param);
  switch (c.trigger) {
    case 'no_clockout': {
      const rows = await q(`select s.clock_in, u.id, u.full_name, u.manager_id, extract(epoch from now() - s.clock_in) / 3600 as h
        from shifts s join users u on u.id = s.user_id where s.clock_out is null and u.active and s.clock_in < now() - ($1 || ' hours')::interval`, [String(p || 12)]);
      return rows.map((r) => ({ subject: r, vars: { עובד: r.full_name, כניסה: fmt(r.clock_in), שעות: String(Math.round(r.h)) }, link: '/attendance' }));
    }
    case 'week_hours': {
      if (today.dow !== 0) return [];
      const rows = await q(`select u.id, u.full_name, u.manager_id, round(sum(extract(epoch from s.clock_out - s.clock_in)) / 3600, 1) as h
        from shifts s join users u on u.id = s.user_id
        where s.clock_out is not null and s.clock_in >= ((now() at time zone ${TZ})::date - 7)::timestamp at time zone ${TZ}
          and s.clock_in < ((now() at time zone ${TZ})::date)::timestamp at time zone ${TZ}
        group by u.id having sum(extract(epoch from s.clock_out - s.clock_in)) / 3600 > $1`, [p || 42]);
      return rows.map((r) => ({ subject: r, vars: { עובד: r.full_name, שעות: String(r.h), סף: String(p || 42) }, link: '/admin/reports?src=shifts&g=user&preset=d30' }));
    }
    case 'pending_requests': {
      const r = await one(`select count(*)::int n from correction_requests where status = 'pending' and created_at < now() - ($1 || ' days')::interval`, [String(p || 0)]);
      return r.n ? [{ subject: null, vars: { כמות: String(r.n) }, link: '/requests' }] : [];
    }
    case 'overdue_tasks': {
      const rows = await q(`select u.id, u.full_name, u.manager_id, count(*)::int n, string_agg(t.title, ', ' order by t.due_date) titles
        from tasks t join users u on u.id = t.assignee_id
        where t.status <> 'done' and t.due_date < (now() at time zone ${TZ})::date and u.active group by u.id`);
      return rows.map((r) => ({ subject: r, vars: { עובד: r.full_name, כמות: String(r.n), משימות: r.titles.slice(0, 300) }, link: '/tasks?late=1' }));
    }
    case 'due_soon': {
      const rows = await q(`select t.id tid, t.title, t.due_date, u.id, u.full_name, u.manager_id from tasks t join users u on u.id = t.assignee_id
        where t.status <> 'done' and u.active and t.due_date = (now() at time zone ${TZ})::date + $1::int`, [Math.max(0, Math.round(p || 1))]);
      return rows.map((r) => ({ subject: r, vars: { משימה: r.title, תאריך: fmtD(r.due_date), עובד: r.full_name }, link: `/tasks?task=${r.tid}` }));
    }
    case 'monthly': {
      if (today.dom !== 1) return [];
      const month = new Date().toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem', month: 'long', year: 'numeric' });
      const rows = await q(`select id, full_name, manager_id from users where active`);
      return rows.map((r) => ({ subject: r, vars: { חודש: month, עובד: r.full_name }, link: '/' }));
    }
    default: return [];
  }
}

export async function sendCustom(c, items, admins) {
  let n = 0;
  for (const it of items) {
    const ids = await who(c, it.subject, admins);
    if (!ids.length) continue;
    await notify(ids, { title: render(c.title, it.vars), body: render(c.body, it.vars), link: it.link, email: c.email });
    n += ids.length;
  }
  return n;
}

// רץ פעם ביום מה-Cron; כל התראה מותאמת נשלחת פעם אחת ביום לכל היותר
export async function runCustomNotifs() {
  const t = await one(`select (now() at time zone ${TZ})::date::text d, extract(dow from now() at time zone ${TZ})::int dow, extract(day from now() at time zone ${TZ})::int dom`);
  const list = await q(`select * from custom_notifs where enabled and (last_run is null or last_run < $1::date)`, [t.d]);
  const admins = await adminIds();
  let sent = 0;
  for (const c of list) {
    try {
      sent += await sendCustom(c, await evaluate(c, t), admins);
      await q(`update custom_notifs set last_run = $1::date where id = $2`, [t.d, c.id]);
    } catch (e) { console.error('custom notif failed', c.id, e?.message); }
  }
  return sent;
}

// "הרצה עכשיו" מהעמוד — מתעלם ממגבלת יום בשבוע/בחודש
export const evaluateOne = (c) => evaluate(c, { dow: 0, dom: 1 });
