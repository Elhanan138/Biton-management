import 'server-only';
import { q, one } from './db';
import { hoursBetween, splitDay, round2, tzParts } from './util';

const RANGE = `clock_in >= (($2 || '-01')::date)::timestamp at time zone 'Asia/Jerusalem'
  and clock_in < (($2 || '-01')::date + interval '1 month')::timestamp at time zone 'Asia/Jerusalem'`;

export const getOpenShift = (userId) =>
  one(`select * from shifts where user_id = $1 and clock_out is null`, [userId]);

export async function monthShifts(userId, month) {
  return q(
    `select s.*, to_char(s.clock_in at time zone 'Asia/Jerusalem', 'YYYY-MM-DD') as day,
       (select status from correction_requests c where c.shift_id = s.id order by c.created_at desc limit 1) as last_req
     from shifts s where s.user_id = $1 and ${RANGE} order by s.clock_in`,
    [userId, month]
  );
}

// סיכום חודשי לעובד: פירוט יומי + שעות נוספות + שכר
export function summarize(shifts, user, settings) {
  const days = new Map();
  let openCount = 0;
  for (const s of shifts) {
    if (!s.clock_out) { openCount++; continue; }
    const d = days.get(s.day) || { day: s.day, shifts: [], hours: 0 };
    d.shifts.push(s);
    d.hours += hoursBetween(s.clock_in, s.clock_out);
    days.set(s.day, d);
  }
  const rate = Number(user.hourly_rate) || 0;
  const r1 = Number(settings.ot1_rate) || 1.25;
  const r2 = Number(settings.ot2_rate) || 1.5;
  const tot = { days: 0, hours: 0, regular: 0, ot1: 0, ot2: 0, pay: 0 };
  const list = [...days.values()].sort((a, b) => a.day.localeCompare(b.day)).map((d) => {
    const sp = splitDay(d.hours, user.daily_hours, settings);
    const pay = rate * (sp.regular + sp.ot1 * r1 + sp.ot2 * r2);
    tot.days++; tot.hours += d.hours; tot.regular += sp.regular; tot.ot1 += sp.ot1; tot.ot2 += sp.ot2; tot.pay += pay;
    return { ...d, ...sp, pay: round2(pay) };
  });
  tot.pay = round2(tot.pay);
  return { days: list, total: tot, openCount, rate };
}

export async function teamMonth(month, settings) {
  const users = await q(`select id, full_name, email, job_title, country, hourly_rate, daily_hours, active from users order by active desc, full_name`);
  const shifts = await q(
    `select s.*, to_char(s.clock_in at time zone 'Asia/Jerusalem', 'YYYY-MM-DD') as day
     from shifts s where ${RANGE.replace(/\$2/g, '$1')} order by s.clock_in`,
    [month]
  );
  const byUser = new Map();
  for (const s of shifts) {
    if (!byUser.has(s.user_id)) byUser.set(s.user_id, []);
    byUser.get(s.user_id).push(s);
  }
  return users
    .map((u) => ({ user: u, ...summarize(byUser.get(u.id) || [], u, settings) }))
    .filter((r) => r.user.active || r.days.length > 0);
}

// נעילת חודש: אחרי אישור לשכר אין שינויים בדיעבד
export const monthOf = (d) => { const p = tzParts(d); return `${p.y}-${p.m}`; };
export const isMonthLocked = async (month) => !!(await one(`select 1 from month_locks where month = $1`, [month]));
export async function lockedMonth(...dates) {
  const ms = [...new Set(dates.filter(Boolean).map(monthOf))];
  if (!ms.length) return null;
  const r = await one(`select month from month_locks where month = any($1::text[]) limit 1`, [ms]);
  return r?.month || null;
}
