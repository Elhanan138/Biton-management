'use server';
import { revalidatePath } from 'next/cache';
import { q, one } from '@/lib/db';
import { requireUser, requireAdmin } from '@/lib/auth';
import { goBack, audit, notifyKey, back, str, intOrNull, readUpload } from '@/lib/server';
import { monthLabel, todayIso } from '@/lib/util';

/* ---------- מסמכים ונהלים ---------- */
export async function uploadDocumentAction(fd) {
  const me = await requireAdmin();
  const f = await readUpload(fd.get('file'));
  if (f.error) back('/documents', { err: f.error });
  const title = str(fd, 'title', 200) || f.name.replace(/\.[^.]+$/, '');
  const category = str(fd, 'category', 80) || 'כללי';
  const d = await one(
    `insert into documents (category, title, name, mime, size, data, uploaded_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`,
    [category, title, f.name, f.mime, f.size, f.data, me.id]
  );
  await audit(me.id, 'upload', 'document', d.id, null, { title, category });
  if (fd.get('notify') === 'on') {
    const all = (await q(`select id from users where active and id <> $1`, [me.id])).map((r) => r.id);
    await notifyKey('doc_new', all, { מסמך: title, קטגוריה: category }, '/documents');
  }
  revalidatePath('/documents');
  back('/documents', { msg: 'המסמך הועלה' });
}

export async function deleteDocumentAction(fd) {
  const me = await requireAdmin();
  const id = intOrNull(fd.get('id'));
  const d = await one(`delete from documents where id = $1 returning title, category`, [id]);
  if (d) await audit(me.id, 'delete', 'document', id, d, null);
  revalidatePath('/documents');
  back('/documents', { msg: 'המסמך נמחק' });
}

/* ---------- תלושי שכר ---------- */
export async function uploadPayslipAction(fd) {
  const me = await requireAdmin();
  const userId = intOrNull(fd.get('user_id'));
  const period = str(fd, 'period', 7);
  if (!userId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) back('/payslips', { err: 'יש לבחור עובד וחודש' });
  const u = await one(`select id, full_name from users where id = $1`, [userId]);
  if (!u) back('/payslips', { err: 'עובד לא נמצא' });
  const f = await readUpload(fd.get('file'));
  if (f.error) back('/payslips', { err: f.error });
  const netRaw = String(fd.get('net') || '').replace(/[^\d.]/g, '');
  const net = netRaw && Number.isFinite(Number(netRaw)) ? Number(netRaw) : null;
  const p = await one(
    `insert into payslips (user_id, period, name, mime, size, data, uploaded_by, net) values ($1,$2,$3,$4,$5,$6,$7,$8)
     on conflict (user_id, period) do update set name = excluded.name, mime = excluded.mime, size = excluded.size,
       data = excluded.data, uploaded_by = excluded.uploaded_by, net = excluded.net, created_at = now()
     returning id`,
    [userId, period, f.name, f.mime, f.size, f.data, me.id, net]
  );
  await audit(me.id, 'upload', 'payslip', p.id, null, { user_id: userId, period });
  await notifyKey('payslip', [userId], { חודש: monthLabel(period) }, '/payslips');
  revalidatePath('/payslips');
  back('/payslips', { msg: `התלוש של ${u.full_name} הועלה` });
}

export async function deletePayslipAction(fd) {
  const me = await requireAdmin();
  const id = intOrNull(fd.get('id'));
  const p = await one(`delete from payslips where id = $1 returning user_id, period`, [id]);
  if (p) await audit(me.id, 'delete', 'payslip', id, p, null);
  revalidatePath('/payslips');
  back('/payslips', { msg: 'התלוש נמחק' });
}

/* ---------- אירועים ---------- */
export async function createEventAction(fd) {
  const me = await requireAdmin();
  const kind = fd.get('kind') === 'update' ? 'update' : 'event';
  const title = str(fd, 'title', 200);
  const date = str(fd, 'event_date', 10) || (kind === 'update' ? todayIso() : '');
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) goBack(fd, '/admin/events', { err: 'יש למלא כותרת ותאריך' });
  const desc = str(fd, 'description', 2000) || null;
  const e = await one(`insert into events (title, event_date, description, kind, pinned, created_by) values ($1,$2,$3,$4,$5,$6) returning id`,
    [title, date, desc, kind, fd.get('pinned') === 'on', me.id]);
  await audit(me.id, 'create', 'event', e.id, null, { title, date, kind });
  if (fd.get('notify') === 'on') {
    const all = (await q(`select id from users where active and id <> $1`, [me.id])).map((r) => r.id);
    await (kind === 'update'
      ? notifyKey('org_update', all, { כותרת: title, תיאור: desc || '' }, '/')
      : notifyKey('org_event', all, { כותרת: title, תאריך: date.split('-').reverse().join('/'), תיאור: desc || '' }, '/'));
  }
  revalidatePath('/', 'layout');
  goBack(fd, '/admin/events', { msg: kind === 'update' ? 'העדכון פורסם' : 'האירוע נוסף' });
}

export async function togglePinAction(fd) {
  const me = await requireAdmin();
  const id = intOrNull(fd.get('id'));
  await q(`update events set pinned = not pinned where id = $1`, [id]);
  await audit(me.id, 'pin', 'event', id, null, null);
  revalidatePath('/', 'layout');
  goBack(fd, '/admin/events', { msg: 'ההצמדה עודכנה' });
}

export async function deleteEventAction(fd) {
  const me = await requireAdmin();
  const id = intOrNull(fd.get('id'));
  const e = await one(`delete from events where id = $1 returning title, event_date`, [id]);
  if (e) await audit(me.id, 'delete', 'event', id, e, null);
  revalidatePath('/', 'layout');
  goBack(fd, '/admin/events', { msg: 'האירוע נמחק' });
}

/* ---------- קליטת עובד ---------- */
export async function toggleOnboardingAction(fd) {
  const me = await requireUser();
  const item = intOrNull(fd.get('item_id'));
  const exists = await one(`select 1 from onboarding_progress where user_id = $1 and item_id = $2`, [me.id, item]);
  if (exists) await q(`delete from onboarding_progress where user_id = $1 and item_id = $2`, [me.id, item]);
  else await q(`insert into onboarding_progress (user_id, item_id) select $1, id from onboarding_items where id = $2 and active on conflict do nothing`, [me.id, item]);
  await audit(me.id, exists ? 'uncheck' : 'check', 'onboarding', item);
  revalidatePath('/', 'layout');
  goBack(fd, '/', { msg: exists ? 'הסימון בוטל' : 'סומן כבוצע ✓' });
}

export async function saveOnboardingItemAction(fd) {
  const me = await requireAdmin();
  const id = intOrNull(fd.get('id'));
  const title = str(fd, 'title', 200);
  if (!title) goBack(fd, '/admin/onboarding', { err: 'חסרה כותרת' });
  const description = str(fd, 'description', 1000) || null;
  if (id) {
    await q(`update onboarding_items set title = $1, description = $2 where id = $3`, [title, description, id]);
    await audit(me.id, 'update', 'onboarding_item', id, null, { title });
  } else {
    const r = await one(`insert into onboarding_items (title, description, sort) values ($1,$2,(select coalesce(max(sort),0)+1 from onboarding_items)) returning id`, [title, description]);
    await audit(me.id, 'create', 'onboarding_item', r.id, null, { title });
  }
  revalidatePath('/', 'layout');
  goBack(fd, '/admin/onboarding', { msg: 'נשמר' });
}

export async function deleteOnboardingItemAction(fd) {
  const me = await requireAdmin();
  const id = intOrNull(fd.get('id'));
  const r = await one(`delete from onboarding_items where id = $1 returning title`, [id]);
  if (r) await audit(me.id, 'delete', 'onboarding_item', id, r, null);
  revalidatePath('/', 'layout');
  goBack(fd, '/admin/onboarding', { msg: 'הפריט נמחק' });
}

/* ---------- התראות ---------- */
export async function markAllReadAction() {
  const me = await requireUser();
  await q(`update notifications set read_at = now() where user_id = $1 and read_at is null`, [me.id]);
  revalidatePath('/', 'layout');
  back('/notifications', { msg: 'כל ההתראות סומנו כנקראו' });
}
