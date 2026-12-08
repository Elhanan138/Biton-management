'use server';
import { revalidatePath } from 'next/cache';
import { q, one } from '@/lib/db';
import { requireUser, requireAdmin } from '@/lib/auth';
import { audit, notifyKey, adminIds, back, str, intOrNull } from '@/lib/server';
import { fromLocalInput, fmtDateTime, validMonth, monthLabel } from '@/lib/util';
import { lockedMonth } from '@/lib/attendance';

const LOCK_ERR = (m) => `חודש ${monthLabel(m)} נעול לשכר — אין אפשרות לשנות`;

const safeBack = (p) => (typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') ? p : '/');

async function overlaps(userId, start, end, exceptId) {
  const r = await one(
    `select id from shifts where user_id = $1 and id <> coalesce($4, -1)
       and clock_in < $3 and coalesce(clock_out, now()) > $2 limit 1`,
    [userId, start, end, exceptId]
  );
  return !!r;
}

export async function clockInAction(fd) {
  const me = await requireUser();
  const ret = safeBack(String(fd.get('back') || '/'));
  const lk = await lockedMonth(new Date());
  if (lk) back(ret, { err: LOCK_ERR(lk) });
  try {
    const s = await one(`insert into shifts (user_id, clock_in, created_by) values ($1, now(), $1) returning *`, [me.id]);
    await audit(me.id, 'clock_in', 'shift', s.id, null, { clock_in: s.clock_in });
  } catch {
    back(ret, { err: 'כבר יש לך משמרת פתוחה' });
  }
  revalidatePath('/', 'layout');
  back(ret, { msg: 'נכנסת למשמרת' });
}

export async function clockOutAction(fd) {
  const me = await requireUser();
  const ret = safeBack(String(fd.get('back') || '/'));
  const s = await one(
    `update shifts set clock_out = greatest(now(), clock_in + interval '1 minute'), updated_at = now()
     where user_id = $1 and clock_out is null returning *`,
    [me.id]
  );
  if (!s) back(ret, { err: 'אין משמרת פתוחה' });
  await audit(me.id, 'clock_out', 'shift', s.id, null, { clock_out: s.clock_out });
  revalidatePath('/', 'layout');
  back(ret, { msg: 'יצאת מהמשמרת' });
}

export async function requestCorrectionAction(fd) {
  const me = await requireUser();
  const shiftId = intOrNull(fd.get('shift_id'));
  const start = fromLocalInput(str(fd, 'clock_in'));
  const end = fromLocalInput(str(fd, 'clock_out'));
  const reason = str(fd, 'reason', 500);
  const ret = safeBack(String(fd.get('back') || '/attendance'));
  if (!start || !end || end <= start) back(ret, { err: 'שעת יציאה חייבת להיות אחרי שעת כניסה' });
  if (end > new Date(Date.now() + 5 * 60000)) back(ret, { err: 'אי אפשר לדווח שעות עתידיות' });
  if (!reason) back(ret, { err: 'יש לכתוב סיבה לתיקון' });
  { const lk = await lockedMonth(start); if (lk) back(ret, { err: LOCK_ERR(lk) }); }
  if (shiftId) {
    const s = await one(`select id from shifts where id = $1 and user_id = $2`, [shiftId, me.id]);
    if (!s) back(ret, { err: 'משמרת לא נמצאה' });
    const dup = await one(`select id from correction_requests where shift_id = $1 and status = 'pending'`, [shiftId]);
    if (dup) back(ret, { err: 'כבר קיימת בקשה ממתינה למשמרת זו' });
  }
  const r = await one(
    `insert into correction_requests (user_id, shift_id, req_clock_in, req_clock_out, reason) values ($1,$2,$3,$4,$5) returning id`,
    [me.id, shiftId, start, end, reason]
  );
  await audit(me.id, 'request_correction', 'correction_request', r.id, null, { shift_id: shiftId, start, end, reason });
  await notifyKey('corr_request', await adminIds(), {
    עובד: me.full_name, סוג: shiftId ? 'תיקון משמרת' : 'הוספת משמרת חסרה', מועד: `${fmtDateTime(start)} – ${fmtDateTime(end)}`, סיבה: reason,
  }, '/requests');
  revalidatePath('/', 'layout');
  back(ret, { msg: 'הבקשה נשלחה לאישור המנהל' });
}

export async function cancelRequestAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('id'));
  await q(`delete from correction_requests where id = $1 and user_id = $2 and status = 'pending'`, [id, me.id]);
  await audit(me.id, 'cancel_request', 'correction_request', id);
  revalidatePath('/', 'layout');
  back('/requests', { msg: 'הבקשה בוטלה' });
}

export async function approveRequestAction(fd) { return reviewRequest(fd, 'approved'); }
export async function rejectRequestAction(fd) { return reviewRequest(fd, 'rejected'); }

async function reviewRequest(fd, decision) {
  const me = await requireAdmin();
  const err = await reviewOne(me, intOrNull(fd.get('id')), decision, str(fd, 'note', 500));
  if (err) back('/requests', { err });
  revalidatePath('/', 'layout');
  back('/requests', { msg: decision === 'approved' ? 'הבקשה אושרה והשעות עודכנו' : 'הבקשה נדחתה' });
}

// אישור מרובה: כל בקשה נבדקת בנפרד; בקשות עם בעיה נשארות ממתינות
export async function bulkApproveAction(fd) {
  const me = await requireAdmin();
  const ids = fd.getAll('ids').map((x) => intOrNull(x)).filter(Boolean);
  if (!ids.length) back('/requests', { err: 'לא נבחרו בקשות' });
  let ok = 0; const errs = [];
  for (const id of ids) {
    const e = await reviewOne(me, id, 'approved', '');
    if (e) errs.push(e); else ok++;
  }
  revalidatePath('/', 'layout');
  if (errs.length) back('/requests', { err: `${ok} אושרו · ${errs.length} לא אושרו: ${errs[0]}` });
  back('/requests', { msg: `${ok} בקשות אושרו והשעות עודכנו` });
}

async function reviewOne(me, id, decision, note) {
  const r = await one(`select * from correction_requests where id = $1 and status = 'pending'`, [id]);
  if (!r) return 'הבקשה כבר טופלה';
  if (decision === 'approved') {
    const old = r.shift_id ? await one(`select clock_in from shifts where id = $1`, [r.shift_id]) : null;
    const lk = await lockedMonth(r.req_clock_in, old?.clock_in);
    if (lk) return LOCK_ERR(lk);
    if (await overlaps(r.user_id, r.req_clock_in, r.req_clock_out, r.shift_id)) {
      return 'השעות המבוקשות חופפות למשמרת אחרת של העובד — תקן ידנית או דחה';
    }
    if (r.shift_id) {
      const before = await one(`select clock_in, clock_out from shifts where id = $1`, [r.shift_id]);
      if (!before) return 'המשמרת המקורית נמחקה';
      await q(`update shifts set clock_in = $1, clock_out = $2, updated_at = now() where id = $3`, [r.req_clock_in, r.req_clock_out, r.shift_id]);
      await audit(me.id, 'approve_correction', 'shift', r.shift_id, before, { clock_in: r.req_clock_in, clock_out: r.req_clock_out, request: id });
    } else {
      const s = await one(
        `insert into shifts (user_id, clock_in, clock_out, created_by, note) values ($1,$2,$3,$4,$5) returning id`,
        [r.user_id, r.req_clock_in, r.req_clock_out, me.id, 'נוסף מבקשת תיקון']
      );
      await audit(me.id, 'approve_correction', 'shift', s.id, null, { clock_in: r.req_clock_in, clock_out: r.req_clock_out, request: id });
    }
  } else {
    await audit(me.id, 'reject_correction', 'correction_request', id, null, { note });
  }
  await q(`update correction_requests set status = $1, reviewed_by = $2, reviewed_at = now(), review_note = $3 where id = $4`, [decision, me.id, note || null, id]);
  await notifyKey('corr_decision', [r.user_id], {
    החלטה: decision === 'approved' ? 'אושרה' : 'נדחתה', מועד: `${fmtDateTime(r.req_clock_in)} – ${fmtDateTime(r.req_clock_out)}`, הערה: note ? `הערת המנהל: ${note}` : '',
  }, '/attendance');
  return null;
}

// מנהל: עריכה/הוספה ישירה של משמרת
export async function adminSaveShiftAction(fd) {
  const me = await requireAdmin();
  const shiftId = intOrNull(fd.get('shift_id'));
  const userId = intOrNull(fd.get('user_id'));
  const start = fromLocalInput(str(fd, 'clock_in'));
  const endRaw = str(fd, 'clock_out');
  const end = endRaw ? fromLocalInput(endRaw) : null;
  const note = str(fd, 'note', 300) || null;
  const ret = safeBack(String(fd.get('back') || '/admin/reports'));
  if (!start || (endRaw && !end) || (end && end <= start)) back(ret, { err: 'שעות לא תקינות' });
  const target = shiftId ? await one(`select * from shifts where id = $1`, [shiftId]) : null;
  const uid = target ? target.user_id : userId;
  if (!uid) back(ret, { err: 'לא נבחר עובד' });
  { const lk = await lockedMonth(start, target?.clock_in); if (lk) back(ret, { err: LOCK_ERR(lk) }); }
  if (end && (await overlaps(uid, start, end, shiftId))) back(ret, { err: 'חפיפה עם משמרת אחרת של העובד' });
  try {
    if (target) {
      await q(`update shifts set clock_in = $1, clock_out = $2, note = $3, updated_at = now() where id = $4`, [start, end, note, shiftId]);
      await audit(me.id, 'admin_edit', 'shift', shiftId, { clock_in: target.clock_in, clock_out: target.clock_out, note: target.note }, { clock_in: start, clock_out: end, note });
    } else {
      const s = await one(`insert into shifts (user_id, clock_in, clock_out, note, created_by) values ($1,$2,$3,$4,$5) returning id`, [uid, start, end, note, me.id]);
      await audit(me.id, 'admin_create', 'shift', s.id, null, { user_id: uid, clock_in: start, clock_out: end, note });
    }
  } catch {
    back(ret, { err: 'לעובד כבר יש משמרת פתוחה' });
  }
  if (uid !== me.id) {
    await notifyKey('shift_edited', [uid], { מועד: `${fmtDateTime(start)} – ${end ? fmtDateTime(end) : 'פתוחה'}` }, '/attendance');
  }
  revalidatePath('/', 'layout');
  back(ret, { msg: 'המשמרת נשמרה' });
}

export async function adminDeleteShiftAction(fd) {
  const me = await requireAdmin();
  const shiftId = intOrNull(fd.get('shift_id'));
  const ret = safeBack(String(fd.get('back') || '/admin/reports'));
  const cur = await one(`select clock_in from shifts where id = $1`, [shiftId]);
  { const lk = await lockedMonth(cur?.clock_in); if (lk) back(ret, { err: LOCK_ERR(lk) }); }
  const before = await one(`delete from shifts where id = $1 returning *`, [shiftId]);
  if (before) await audit(me.id, 'admin_delete', 'shift', shiftId, before, null);
  revalidatePath('/', 'layout');
  back(ret, { msg: 'המשמרת נמחקה' });
}

// נעילה/פתיחה של חודש לשכר (אדמין)
export async function toggleMonthLockAction(fd) {
  const me = await requireAdmin();
  const month = validMonth(String(fd.get('month') || ''));
  const del = await one(`delete from month_locks where month = $1 returning month`, [month]);
  if (!del) await q(`insert into month_locks (month, locked_by) values ($1, $2)`, [month, me.id]);
  await audit(me.id, del ? 'unlock' : 'lock', 'month', null, null, { month });
  revalidatePath('/', 'layout');
  back(`/admin/reports?src=payroll&month=${month}`, { msg: del ? `חודש ${monthLabel(month)} נפתח לעריכה` : `חודש ${monthLabel(month)} ננעל 🔒` });
}
