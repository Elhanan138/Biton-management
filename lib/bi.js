import 'server-only';
import { q } from './db';
import { STATUS_LABEL, PRIORITY_LABEL, ROLE_LABEL, WEEKDAYS } from './util';
import { DEV_KIND, DEV_STATUS, DEV_PRIORITY } from './dev';

// מנוע BI: מקורות נתונים, שדות (קטגוריה/מספר/תאריך), קיבוץ ומדדים — בהשראת הדוחות של Blossom PM
const TZ = `'Asia/Jerusalem'`;
const day = (col) => `to_char(${col} at time zone ${TZ}, 'YYYY-MM-DD')`;
const hours = (a, b) => `round((extract(epoch from (${b} - ${a})) / 3600)::numeric, 2)::float`;
const REQ = { pending: 'ממתינה', approved: 'אושרה', rejected: 'נדחתה' };
const yesNo = (v) => (v ? 'כן' : 'לא');

export const SOURCES = {
  shifts: {
    label: 'משמרות ונוכחות', icon: 'clock', desc: 'שעות עבודה לפי עובד, מחלקה, יום ושעה',
    dated: true, group: 'employee', metric: 'sum:hours',
    fields: {
      employee: { label: 'עובד', type: 'cat' }, department: { label: 'מחלקה', type: 'cat' }, job_title: { label: 'תפקיד', type: 'cat' },
      date: { label: 'תאריך', type: 'date' }, weekday: { label: 'יום בשבוע', type: 'cat', order: WEEKDAYS.map((d) => `יום ${d}`) },
      start_hour: { label: 'שעת כניסה', type: 'cat' }, state: { label: 'מצב', type: 'cat' }, hours: { label: 'שעות', type: 'num', unit: 'h' },
    },
    async load(from, to) {
      const r = await q(`select u.full_name as employee, coalesce(u.department, 'ללא מחלקה') as department, coalesce(u.job_title, 'ללא תפקיד') as job_title,
        ${day('s.clock_in')} as date, extract(dow from s.clock_in at time zone ${TZ})::int as dow,
        lpad(extract(hour from s.clock_in at time zone ${TZ})::int::text, 2, '0') || ':00' as start_hour,
        case when s.clock_out is null then 'פתוחה' else 'סגורה' end as state,
        case when s.clock_out is null then 0 else ${hours('s.clock_in', 's.clock_out')} end as hours
        from shifts s join users u on u.id = s.user_id where s.clock_in >= $1::date and s.clock_in < ($2::date + 1) order by s.clock_in`, [from, to]);
      return r.map((x) => ({ ...x, weekday: `יום ${WEEKDAYS[x.dow]}` }));
    },
    kpis: (rows) => {
      const h = sum(rows, 'hours'), days = new Set(rows.map((r) => r.employee + r.date)).size, ppl = new Set(rows.map((r) => r.employee)).size;
      return [['סה״כ שעות', fmtH(h)], ['משמרות', rows.length], ['עובדים פעילים', ppl], ['ממוצע ליום עבודה', fmtH(days ? h / days : 0)]];
    },
  },
  tasks: {
    label: 'משימות', icon: 'tasks', desc: 'סטטוס, עדיפות, אחראים, רשימות ואיחורים',
    dated: true, dateLabel: 'נוצרו', group: 'status', metric: 'count',
    fields: {
      title: { label: 'משימה', type: 'text' }, status: { label: 'סטטוס', type: 'cat', order: Object.values(STATUS_LABEL) },
      priority: { label: 'עדיפות', type: 'cat', order: Object.values(PRIORITY_LABEL) }, assignee: { label: 'אחראי', type: 'cat' },
      creator: { label: 'נוצר ע״י', type: 'cat' }, list: { label: 'רשימה', type: 'cat' }, late: { label: 'באיחור', type: 'cat' },
      date: { label: 'תאריך יצירה', type: 'date' }, due: { label: 'תאריך יעד', type: 'date' },
      days_to_done: { label: 'ימים עד השלמה', type: 'num' }, checklist: { label: 'פריטי צ׳קליסט', type: 'num' },
    },
    async load(from, to) {
      const r = await q(`select t.title, t.status, t.priority, coalesce(a.full_name, 'ללא אחראי') as assignee, coalesce(c.full_name, '—') as creator,
        coalesce(tp.name, 'ללא רשימה') as list, ${day('t.created_at')} as date, to_char(t.due_date, 'YYYY-MM-DD') as due,
        (t.status <> 'done' and t.due_date < (now() at time zone ${TZ})::date) as late,
        case when t.completed_at is not null then round((extract(epoch from (t.completed_at - t.created_at)) / 86400)::numeric, 1)::float end as days_to_done,
        jsonb_array_length(t.checklist) as checklist
        from tasks t left join users a on a.id = t.assignee_id left join users c on c.id = t.created_by left join topics tp on tp.id = t.topic_id
        where t.created_at >= $1::date and t.created_at < ($2::date + 1) order by t.created_at desc`, [from, to]);
      return r.map((x) => ({ ...x, status: STATUS_LABEL[x.status], priority: PRIORITY_LABEL[x.priority], late: yesNo(x.late) }));
    },
    kpis: (rows) => {
      const done = rows.filter((r) => r.status === STATUS_LABEL.done).length, d = rows.filter((r) => r.days_to_done != null);
      return [['סה״כ משימות', rows.length], ['הושלמו', `${done} · ${pct(done, rows.length)}`], ['באיחור', rows.filter((r) => r.late === 'כן').length], ['ממוצע ימים להשלמה', d.length ? (sum(d, 'days_to_done') / d.length).toFixed(1) : '—']];
    },
  },
  requests: {
    label: 'בקשות תיקון שעות', icon: 'inbox', desc: 'בקשות לפי עובד, סטטוס וזמן טיפול',
    dated: true, dateLabel: 'הוגשו', group: 'status', metric: 'count',
    fields: {
      employee: { label: 'עובד', type: 'cat' }, status: { label: 'סטטוס', type: 'cat', order: Object.values(REQ) }, reviewer: { label: 'טופל ע״י', type: 'cat' },
      kind: { label: 'סוג', type: 'cat' }, date: { label: 'תאריך הגשה', type: 'date' }, reason: { label: 'סיבה', type: 'text' },
      hours: { label: 'שעות מבוקשות', type: 'num', unit: 'h' }, review_hours: { label: 'שעות עד טיפול', type: 'num' },
    },
    async load(from, to) {
      const r = await q(`select u.full_name as employee, r.status, coalesce(v.full_name, '—') as reviewer, case when r.shift_id is null then 'משמרת חסרה' else 'תיקון משמרת' end as kind,
        ${day('r.created_at')} as date, r.reason, ${hours('r.req_clock_in', 'r.req_clock_out')} as hours,
        case when r.reviewed_at is not null then ${hours('r.created_at', 'r.reviewed_at')} end as review_hours
        from correction_requests r join users u on u.id = r.user_id left join users v on v.id = r.reviewed_by
        where r.created_at >= $1::date and r.created_at < ($2::date + 1) order by r.created_at desc`, [from, to]);
      return r.map((x) => ({ ...x, status: REQ[x.status] }));
    },
    kpis: (rows) => {
      const rv = rows.filter((r) => r.review_hours != null);
      return [['בקשות', rows.length], ['ממתינות', rows.filter((r) => r.status === REQ.pending).length], ['אושרו', `${rows.filter((r) => r.status === REQ.approved).length} · ${pct(rows.filter((r) => r.status === REQ.approved).length, rows.length)}`], ['זמן טיפול ממוצע', rv.length ? fmtH(sum(rv, 'review_hours') / rv.length) : '—']];
    },
  },
  users: {
    label: 'עובדים', icon: 'users', desc: 'כוח אדם לפי מחלקה, תפקיד, מנהל והרשאה',
    dated: false, group: 'department', metric: 'count',
    fields: {
      employee: { label: 'עובד', type: 'text' }, department: { label: 'מחלקה', type: 'cat' }, job_title: { label: 'תפקיד', type: 'cat' },
      manager: { label: 'מנהל ישיר', type: 'cat' }, role: { label: 'הרשאה', type: 'cat' }, state: { label: 'סטטוס', type: 'cat' },
      country: { label: 'מדינה', type: 'cat' }, start_year: { label: 'שנת קליטה', type: 'cat' },
      hourly_rate: { label: 'תעריף שעתי', type: 'num', unit: '₪' }, daily_hours: { label: 'תקן יומי', type: 'num', unit: 'h' },
    },
    async load() {
      const r = await q(`select u.full_name as employee, coalesce(u.department, 'ללא מחלקה') as department, coalesce(u.job_title, 'ללא תפקיד') as job_title,
        coalesce(m.full_name, 'ללא מנהל') as manager, u.role, u.active, coalesce(u.country, '—') as country,
        coalesce(extract(year from u.start_date)::text, 'לא ידוע') as start_year, u.hourly_rate::float as hourly_rate, u.daily_hours::float as daily_hours
        from users u left join users m on m.id = u.manager_id order by u.full_name`);
      return r.map((x) => ({ ...x, role: ROLE_LABEL[x.role], state: x.active ? 'פעיל' : 'לא פעיל' }));
    },
    kpis: (rows) => {
      const a = rows.filter((r) => r.state === 'פעיל');
      return [['עובדים פעילים', a.length], ['מחלקות', new Set(a.map((r) => r.department)).size], ['מנהלי מערכת', a.filter((r) => r.role === ROLE_LABEL.admin).length], ['תעריף ממוצע', a.length ? `₪${(sum(a, 'hourly_rate') / a.length).toFixed(0)}` : '—']];
    },
  },
  dev: {
    label: 'פיתוח ושיפורים', icon: 'code', desc: 'תקלות, שיפורים ופיצ׳רים לפי סטטוס וסוג', pm: true,
    dated: true, dateLabel: 'נפתחו', group: 'kind', metric: 'count',
    fields: {
      title: { label: 'נושא', type: 'text' }, kind: { label: 'סוג', type: 'cat', order: Object.values(DEV_KIND) }, status: { label: 'סטטוס', type: 'cat', order: Object.values(DEV_STATUS) },
      priority: { label: 'דחיפות', type: 'cat', order: Object.values(DEV_PRIORITY) }, date: { label: 'תאריך פתיחה', type: 'date' }, days_to_done: { label: 'ימים עד ביצוע', type: 'num' },
    },
    async load(from, to) {
      const r = await q(`select title, kind, status, priority, ${day('created_at')} as date,
        case when done_at is not null then round((extract(epoch from (done_at - created_at)) / 86400)::numeric, 1)::float end as days_to_done
        from dev_items where created_at >= $1::date and created_at < ($2::date + 1) order by created_at desc`, [from, to]);
      return r.map((x) => ({ ...x, kind: DEV_KIND[x.kind], status: DEV_STATUS[x.status], priority: DEV_PRIORITY[x.priority] }));
    },
    kpis: (rows) => {
      const done = rows.filter((r) => r.status === DEV_STATUS.done).length;
      return [['פריטים', rows.length], ['בוצעו', `${done} · ${pct(done, rows.length)}`], ['באגים', rows.filter((r) => r.kind === DEV_KIND.bug).length], ['פתוחים', rows.length - done - rows.filter((r) => r.status === DEV_STATUS.frozen).length]];
    },
  },
};

export const sum = (rows, k) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0);
export const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '0%');
export const fmtH = (h) => { const m = Math.round((Number(h) || 0) * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

// קיבוץ תאריכים לפי יום/שבוע/חודש
export function bucket(d, gr) {
  if (!d) return 'ללא תאריך';
  if (gr === 'month') return d.slice(0, 7);
  if (gr === 'week') { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - t.getUTCDay()); return t.toISOString().slice(0, 10); }
  return d;
}

// הפעלת קיבוץ + מדד
export function aggregate(rows, src, g, metric, gr) {
  const f = src.fields[g];
  const [agg, mk] = metric.split(':');
  const map = new Map();
  for (const r of rows) {
    const key = f?.type === 'date' ? bucket(r[g], gr) : (r[g] ?? '(ריק)');
    const e = map.get(key) || { key: String(key), n: 0, s: 0, c: 0 };
    e.n++;
    if (mk && r[mk] != null) { e.s += Number(r[mk]) || 0; e.c++; }
    map.set(key, e);
  }
  let out = [...map.values()].map((e) => ({ key: e.key, value: agg === 'count' ? e.n : agg === 'sum' ? e.s : e.c ? e.s / e.c : 0, n: e.n }));
  if (f?.type === 'date') out.sort((a, b) => a.key.localeCompare(b.key));
  else if (f?.order) out.sort((a, b) => (f.order.indexOf(a.key) + 1 || 999) - (f.order.indexOf(b.key) + 1 || 999));
  else out.sort((a, b) => b.value - a.value);
  return out;
}

// טווח תאריכים מפרמטרים (ברירת מחדל: החודש)
export function resolveRange(sp) {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Jerusalem' }));
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const p = sp.range || (ok(sp.from) && ok(sp.to) ? 'custom' : 'month');
  const y = now.getFullYear(), m = now.getMonth();
  const R = {
    month: [new Date(y, m, 1), now], prev: [new Date(y, m - 1, 1), new Date(y, m, 0)],
    d30: [new Date(now - 29 * 864e5), now], d90: [new Date(now - 89 * 864e5), now], year: [new Date(y, 0, 1), now], all: [new Date(2000, 0, 1), now],
  };
  if (p === 'custom' && ok(sp.from) && ok(sp.to)) return { preset: 'custom', from: sp.from <= sp.to ? sp.from : sp.to, to: sp.from <= sp.to ? sp.to : sp.from };
  const [a, b] = R[p] || R.month;
  return { preset: R[p] ? p : 'month', from: iso(a), to: iso(b) };
}
export const PRESETS = [['month', 'החודש'], ['prev', 'חודש קודם'], ['d30', '30 יום'], ['d90', '90 יום'], ['year', 'השנה'], ['all', 'הכל']];

export function applyFilters(rows, src, sp) {
  const fs = Object.keys(src.fields).filter((k) => src.fields[k].type === 'cat' && sp[`f_${k}`]);
  const qq = (sp.q || '').trim().toLowerCase();
  return rows.filter((r) => fs.every((k) => String(r[k]) === sp[`f_${k}`]) && (!qq || Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(qq))));
}

export function metricOptions(src) {
  const nums = Object.entries(src.fields).filter(([, f]) => f.type === 'num');
  return [['count', 'כמות רשומות'], ...nums.flatMap(([k, f]) => [[`sum:${k}`, `סכום ${f.label}`], [`avg:${k}`, `ממוצע ${f.label}`]])];
}
export const fmtMetric = (src, metric, v) => {
  const [agg, k] = metric.split(':');
  if (agg === 'count') return String(Math.round(v));
  const u = src.fields[k]?.unit;
  if (u === 'h') return fmtH(v);
  if (u === '₪') return `₪${Number(v).toLocaleString('he-IL', { maximumFractionDigits: 0 })}`;
  return Number(v).toLocaleString('he-IL', { maximumFractionDigits: 1 });
};
