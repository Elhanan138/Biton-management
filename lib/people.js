import 'server-only';
import { q } from './db';
import { todayIso, isoDate } from './util';

// ימי הולדת ואירועים בטווח הימים הקרובים (לפי שעון ישראל)
export async function upcoming(days = 30) {
  const today = todayIso();
  const t0 = new Date(today + 'T00:00:00Z');
  const users = await q(`select id, full_name, birthday from users where active and birthday is not null`);
  const items = [];
  for (const u of users) {
    const b = isoDate(u.birthday);
    const [, mm, dd] = b.split('-');
    for (const y of [t0.getUTCFullYear(), t0.getUTCFullYear() + 1]) {
      let d = new Date(`${y}-${mm}-${dd}T00:00:00Z`);
      if (d.getUTCMonth() + 1 !== Number(mm)) d = new Date(`${y}-03-01T00:00:00Z`); // 29/2
      const diff = Math.round((d - t0) / 86400000);
      if (diff >= 0 && diff <= days) { items.push({ kind: 'birthday', date: d.toISOString().slice(0, 10), diff, title: u.full_name, userId: u.id }); break; }
    }
  }
  const evs = await q(
    `select id, title, event_date, description from events
     where kind = 'event' and event_date >= $1::date and event_date <= $1::date + $2::int order by event_date`,
    [today, days]
  );
  for (const e of evs) {
    const d = isoDate(e.event_date);
    items.push({ kind: 'event', date: d, diff: Math.round((new Date(d + 'T00:00:00Z') - t0) / 86400000), title: e.title, description: e.description, id: e.id });
  }
  return items.sort((a, b) => a.diff - b.diff);
}

export const whenLabel = (diff) => (diff === 0 ? 'היום' : diff === 1 ? 'מחר' : `בעוד ${diff} ימים`);
