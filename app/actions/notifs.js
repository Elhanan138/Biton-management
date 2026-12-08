'use server';
import { revalidatePath } from 'next/cache';
import { q, one } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { audit, back, notify, adminIds, intOrNull } from '@/lib/server';
import { byKey, trigByKey, render, RECIPIENTS } from '@/lib/notifCatalog';
import { sendCustom, evaluateOne } from '@/lib/customNotifs';

const PAGE = '/admin/notifications';
const txt = (fd, k, n) => String(fd.get(k) ?? '').replace(/\r/g, '').trim().slice(0, n);
const ret = (fd, fallback = PAGE) => { const b = String(fd.get('back') || ''); return b.startsWith(PAGE) ? b : fallback; };
const done = () => revalidatePath(PAGE);

export async function toggleNotifAction(fd) {
  const me = await requireAdmin();
  const key = String(fd.get('key') || '');
  const cid = intOrNull(fd.get('cid'));
  if (cid) {
    const c = await one(`update custom_notifs set enabled = not enabled where id = $1 returning name, enabled`, [cid]);
    if (c) await audit(me.id, c.enabled ? 'enable' : 'disable', 'notification', `custom:${cid}`, null, null);
    done(); back(ret(fd), { msg: c?.enabled ? `"${c.name}" הופעלה` : `"${c?.name}" כובתה` });
  }
  const def = byKey(key);
  if (!def) back(PAGE, { err: 'התראה לא קיימת' });
  const r = await one(`insert into notif_settings (key, enabled) values ($1, false)
    on conflict (key) do update set enabled = not notif_settings.enabled, updated_at = now() returning enabled`, [key]);
  await audit(me.id, r.enabled ? 'enable' : 'disable', 'notification', key, null, null);
  done(); back(ret(fd), { msg: r.enabled ? `"${def.label}" הופעלה` : `"${def.label}" כובתה` });
}

export async function saveNotifAction(fd) {
  const me = await requireAdmin();
  const key = String(fd.get('key') || '');
  const def = byKey(key);
  if (!def) back(PAGE, { err: 'התראה לא קיימת' });
  const title = txt(fd, 'title', 200);
  if (!title) back(ret(fd), { err: 'כותרת היא שדה חובה' });
  const body = txt(fd, 'body', 1000);
  const enabled = fd.get('enabled') === 'on';
  const email = fd.get('email') === 'on';
  await q(`insert into notif_settings (key, enabled, email, title, body) values ($1,$2,$3,$4,$5)
    on conflict (key) do update set enabled = $2, email = $3, title = $4, body = $5, updated_at = now()`,
  [key, enabled, email, title === def.title ? null : title, body === def.body ? null : body]);
  await audit(me.id, 'update', 'notification', key, null, { enabled, email, title, body });
  done(); back(PAGE, { msg: 'ההתראה נשמרה' });
}

export async function resetNotifAction(fd) {
  const me = await requireAdmin();
  const key = String(fd.get('key') || '');
  await q(`delete from notif_settings where key = $1`, [key]);
  await audit(me.id, 'reset', 'notification', key, null, null);
  done(); back(`${PAGE}?edit=${encodeURIComponent(key)}`, { msg: 'הוחזר לברירת המחדל' });
}

function customFields(fd, trig) {
  const recipients = fd.getAll('recipients').map(String).filter((r) => RECIPIENTS[r]);
  const p = trig.param ? Number(fd.get('param')) : null;
  return {
    name: txt(fd, 'name', 80) || trig.label, title: txt(fd, 'title', 200), body: txt(fd, 'body', 1000),
    enabled: fd.get('enabled') === 'on', email: fd.get('email') === 'on', recipients,
    param: trig.param ? (Number.isFinite(p) && p >= 0 ? p : trig.param.def) : null,
  };
}

export async function saveCustomAction(fd) {
  const me = await requireAdmin();
  const id = intOrNull(fd.get('cid'));
  const trig = trigByKey(String(fd.get('trigger') || ''));
  if (!trig) back(PAGE, { err: 'סוג התראה לא קיים' });
  const f = customFields(fd, trig);
  if (!f.title) back(ret(fd), { err: 'כותרת היא שדה חובה' });
  if (!f.recipients.length) back(ret(fd), { err: 'יש לבחור לפחות נמען אחד' });
  if (id) {
    await q(`update custom_notifs set name=$1, title=$2, body=$3, enabled=$4, email=$5, recipients=$6, param=$7 where id=$8`,
      [f.name, f.title, f.body, f.enabled, f.email, f.recipients, f.param, id]);
  } else {
    await q(`insert into custom_notifs (trigger, name, title, body, enabled, email, recipients, param, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [trig.key, f.name, f.title, f.body, f.enabled, f.email, f.recipients, f.param, me.id]);
  }
  await audit(me.id, id ? 'update' : 'create', 'notification', `custom:${id || 'new'}`, null, f);
  done(); back(PAGE, { msg: id ? 'ההתראה נשמרה' : 'ההתראה המותאמת נוצרה' });
}

export async function deleteCustomAction(fd) {
  const me = await requireAdmin();
  const id = intOrNull(fd.get('cid'));
  const c = await one(`delete from custom_notifs where id = $1 returning name`, [id]);
  await audit(me.id, 'delete', 'notification', `custom:${id}`, c, null);
  done(); back(PAGE, { msg: 'ההתראה נמחקה' });
}

// שליחת טסט: הנוסח שבטופס (גם לפני שמירה) עם נתוני דוגמה, למשתמש שנבחר
export async function testNotifAction(fd) {
  const me = await requireAdmin();
  const inline = fd.get('inline') === '1';
  const fail = (err) => (inline ? { err } : back(ret(fd), { err }));
  const to = intOrNull(fd.get('to'));
  const u = to && await one(`select id, full_name from users where id = $1 and active`, [to]);
  if (!u) return fail('יש לבחור משתמש לשליחת הטסט');
  const key = String(fd.get('key') || '');
  const def = byKey(key) || trigByKey(String(fd.get('trigger') || ''));
  if (!def) return fail('יש לבחור התראה');
  const title = txt(fd, 'title', 200) || def.title;
  const body = fd.has('body') ? txt(fd, 'body', 1000) : def.body;
  const saved = byKey(key) && !fd.has('title') ? await one(`select email from notif_settings where key = $1`, [key]) : null;
  const email = fd.has('title') ? fd.get('email') === 'on' : (saved?.email ?? def.email !== false);
  await notify([u.id], { title: `[טסט] ${render(title, def.vars)}`, body: render(body, def.vars), link: PAGE, email });
  await audit(me.id, 'test', 'notification', key || def.key, null, { to: u.id });
  const msg = `טסט נשלח ל${u.full_name}${email && process.env.RESEND_API_KEY ? ' (פעמון + מייל)' : ''}`;
  if (inline) return { msg };
  back(ret(fd), { msg });
}

// הרצה מיידית של התראה מותאמת על הנתונים האמיתיים
export async function runCustomNowAction(fd) {
  await requireAdmin();
  const c = await one(`select * from custom_notifs where id = $1`, [intOrNull(fd.get('cid'))]);
  if (!c) back(PAGE, { err: 'התראה לא קיימת' });
  const n = await sendCustom(c, await evaluateOne(c), await adminIds());
  back(ret(fd), { msg: n ? `נשלחו ${n} התראות` : 'אין כרגע מה לשלוח לפי התנאי' });
}
