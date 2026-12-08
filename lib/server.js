import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { q, one } from './db';
import { sendEmail } from './email';
import { byKey, render } from './notifCatalog';

export const getSettings = cache(async () =>
  one(`select id, org_name, primary_h, primary_s, primary_l, logo_mime, logo_updated_at,
       (logo_data is not null) as has_logo, ot1_rate, ot2_rate, ot1_hours from settings where id = 1`)
);

export async function audit(actorId, action, entity, entityId, before = null, after = null) {
  await q(
    `insert into audit_log (actor_id, action, entity, entity_id, before, after) values ($1,$2,$3,$4,$5,$6)`,
    [actorId ?? null, action, entity, entityId == null ? null : String(entityId),
      before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null]
  );
}

// התראה בפעמון + מייל (אם הוגדר ספק מייל)
export async function notify(userIds, { title, body = '', link = '/', email = true }) {
  const ids = [...new Set((userIds || []).filter(Boolean).map(Number))];
  if (!ids.length) return;
  for (const id of ids) {
    await q(`insert into notifications (user_id, title, body, link) values ($1,$2,$3,$4)`, [id, title, body, link]);
  }
  if (!email) return;
  const users = await q(`select email from users where id = any($1::int[]) and active`, [ids]);
  for (const u of users) {
    try { await sendEmail({ to: u.email, subject: title, text: body, link }); } catch (e) { console.error('email failed', e?.message); }
  }
}

// התראה לפי קטלוג: מכבדת הפעלה/כיבוי, נוסח מותאם ומייל מהגדרות ההתראות
export async function notifyKey(key, userIds, vars = {}, link = '/', { email: emailOk = true } = {}) {
  const def = byKey(key);
  if (!def) return;
  const st = await one(`select enabled, email, title, body from notif_settings where key = $1`, [key]);
  if (st && !st.enabled) return;
  const email = (st?.email ?? def.email) && emailOk;
  await notify(userIds, { title: render(st?.title || def.title, vars), body: render(st?.body ?? def.body, vars), link, email });
}

export async function adminIds() {
  return (await q(`select id from users where role = 'admin' and active`)).map((r) => r.id);
}

export function back(path, { msg, err } = {}) {
  const u = new URL(path, 'http://x');
  if (msg) u.searchParams.set('msg', msg);
  if (err) u.searchParams.set('err', err);
  redirect(u.pathname + u.search);
}

export const MAX_FILE = 4 * 1024 * 1024; // מגבלת גוף בקשה ב-Vercel ~4.5MB

export async function readUpload(file, { images = false } = {}) {
  if (!file || typeof file === 'string' || !file.size) return { error: 'לא נבחר קובץ' };
  if (file.size > MAX_FILE) return { error: 'הקובץ גדול מ-4MB' };
  const mime = file.type || 'application/octet-stream';
  if (images && !/^image\/(png|jpeg|svg\+xml|webp|gif)$/.test(mime)) return { error: 'יש להעלות תמונה (PNG/JPG/SVG/WebP)' };
  const buf = Buffer.from(await file.arrayBuffer());
  return { name: (file.name || 'file').slice(0, 200), mime, size: file.size, data: buf.toString('base64') };
}

export function fileResponse(row, { inline = false } = {}) {
  const buf = Buffer.from(row.data, 'base64');
  const safeInline = inline && /^(image\/(png|jpeg|webp|gif)|application\/pdf)$/.test(row.mime);
  return new Response(buf, {
    headers: {
      'Content-Type': row.mime,
      'Content-Length': String(buf.length),
      'Content-Disposition': `${safeInline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(row.name)}`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}

export const str = (fd, k, max = 2000) => String(fd.get(k) ?? '').trim().slice(0, max);
export const intOrNull = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };

// שליחת תזכורות שהגיע זמנן — נקרא בכל טעינת עמוד ומ-cron (בטוח לריצה מקבילה: update ... returning)
export async function deliverDueReminders() {
  const due = await q(
    `update task_reminders r set sent_at = now()
     from tasks t where t.id = r.task_id and r.sent_at is null and r.remind_at <= now()
     returning r.user_id, r.note, r.email, t.id as task_id, t.title`
  );
  for (const r of due) {
    await notifyKey('task_reminder', [r.user_id], { משימה: r.title, הערה: r.note || 'הגיע הזמן לטפל במשימה' }, `/tasks/${r.task_id}`, { email: r.email });
  }
  return due.length;
}

// חזרה לעמוד שממנו נשלח הטופס (שדה back), רק נתיב פנימי
export function goBack(fd, fallback, opts) {
  const b = String(fd.get('back') || '');
  back(b.startsWith('/') && !b.startsWith('//') ? b : fallback, opts);
}
