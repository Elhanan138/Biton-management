'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';
import { q, one } from '@/lib/db';
import { requireAdmin, hashPassword, startSession } from '@/lib/auth';
import { audit, back, str, intOrNull, readUpload } from '@/lib/server';
import { sendEmail } from '@/lib/email';

// סיסמה זמנית מוצגת פעם אחת דרך עוגייה קצרת-חיים (לא ב-URL)
async function flashPassword(userId, password, mailed) {
  const jar = await cookies();
  jar.set('pw_flash', JSON.stringify({ u: userId, p: password, m: mailed }), {
    httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: `/admin/users/${userId}`, maxAge: 90,
  });
}

const dateOrNull = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);
const timeOrNull = (v) => (/^\d{2}:\d{2}$/.test(v || '') ? v : null);
const num = (v, def, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };

function userFields(fd) {
  return {
    full_name: str(fd, 'full_name', 120),
    email: str(fd, 'email', 200).toLowerCase(),
    role: fd.get('role') === 'admin' ? 'admin' : 'employee',
    job_title: str(fd, 'job_title', 120) || null,
    phone: str(fd, 'phone', 40) || null,
    country: str(fd, 'country', 80) || null,
    birthday: dateOrNull(str(fd, 'birthday')),
    start_date: dateOrNull(str(fd, 'start_date')),
    hourly_rate: num(fd.get('hourly_rate'), 0, 0, 100000),
    daily_hours: num(fd.get('daily_hours'), 8.6, 1, 24),
    shift_start: timeOrNull(str(fd, 'shift_start')),
    shift_end: timeOrNull(str(fd, 'shift_end')),
    work_days: fd.getAll('work_days').map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6),
  };
}

async function sendWelcome(u, password) {
  const base = (process.env.APP_URL || '').replace(/\/$/, '');
  return sendEmail({
    to: u.email,
    subject: 'נפתח לך חשבון בפורטל',
    text: `שלום ${u.full_name},\nנפתח עבורך חשבון בפורטל הארגוני.\nאימייל: ${u.email}\nסיסמה זמנית: ${password}\nמומלץ להחליף סיסמה בכניסה הראשונה (בעמוד הפרופיל).${base ? '' : ''}`,
    link: '/login',
  });
}

export async function createUserAction(fd) {
  const me = await requireAdmin();
  const f = userFields(fd);
  if (!f.full_name || !/^\S+@\S+\.\S+$/.test(f.email)) back('/admin/users/new', { err: 'יש למלא שם מלא ואימייל תקין' });
  let password = String(fd.get('password') || '');
  if (!password) password = randomBytes(6).toString('base64url');
  if (password.length < 8) password = password + randomBytes(4).toString('hex');
  const exists = await one(`select id from users where lower(email) = $1`, [f.email]);
  if (exists) back('/admin/users/new', { err: 'כבר קיים משתמש עם האימייל הזה' });
  const u = await one(
    `insert into users (email, password_hash, full_name, role, job_title, phone, country, birthday, start_date,
       hourly_rate, daily_hours, shift_start, shift_end, work_days)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) returning id`,
    [f.email, await hashPassword(password), f.full_name, f.role, f.job_title, f.phone, f.country, f.birthday, f.start_date,
      f.hourly_rate, f.daily_hours, f.shift_start, f.shift_end, f.work_days]
  );
  await audit(me.id, 'create', 'user', u.id, null, { ...f });
  let mailed = false;
  if (fd.get('send_welcome') === 'on') { try { mailed = await sendWelcome(f, password); } catch { mailed = false; } }
  revalidatePath('/admin/users');
  await flashPassword(u.id, password, mailed);
  back(`/admin/users/${u.id}`, { msg: 'העובד נוצר' });
}

export async function updateUserAction(fd) {
  const me = await requireAdmin();
  const id = Number(fd.get('id'));
  const before = await one(`select * from users where id = $1`, [id]);
  if (!before) back('/admin/users', { err: 'עובד לא נמצא' });
  if (before.is_superadmin && !me.is_superadmin) back(`/admin/users/${id}`, { err: 'לא ניתן לערוך מנהל מוצר' });
  const f = userFields(fd);
  const active = fd.get('active') === 'on';
  const ret = `/admin/users/${id}`;
  if (!f.full_name || !/^\S+@\S+\.\S+$/.test(f.email)) back(ret, { err: 'יש למלא שם מלא ואימייל תקין' });
  const dup = await one(`select id from users where lower(email) = $1 and id <> $2`, [f.email, id]);
  if (dup) back(ret, { err: 'האימייל כבר בשימוש' });
  if (before.role === 'admin' && (f.role !== 'admin' || !active)) {
    const admins = await one(`select count(*)::int as n from users where role = 'admin' and active and id <> $1`, [id]);
    if (admins.n === 0) back(ret, { err: 'חייב להישאר לפחות מנהל פעיל אחד' });
  }
  const bump = !active && before.active ? 1 : 0; // השבתה מנתקת סשנים
  await q(
    `update users set email=$1, full_name=$2, role=$3, job_title=$4, phone=$5, country=$6, birthday=$7, start_date=$8,
       hourly_rate=$9, daily_hours=$10, shift_start=$11, shift_end=$12, work_days=$13, active=$14,
       session_version = session_version + $15 where id=$16`,
    [f.email, f.full_name, f.role, f.job_title, f.phone, f.country, f.birthday, f.start_date,
      f.hourly_rate, f.daily_hours, f.shift_start, f.shift_end, f.work_days, active, bump, id]
  );
  const pick = (o) => ({ email: o.email, full_name: o.full_name, role: o.role, hourly_rate: String(o.hourly_rate), daily_hours: String(o.daily_hours),
    shift_start: o.shift_start, shift_end: o.shift_end, work_days: o.work_days, active: o.active, job_title: o.job_title, country: o.country });
  await audit(me.id, 'update', 'user', id, pick(before), pick({ ...f, active }));
  if (!active && before.active) {
    await q(`update shifts set clock_out = now(), note = coalesce(note,'') || ' נסגר בהשבתת עובד', updated_at = now() where user_id = $1 and clock_out is null`, [id]);
  }
  revalidatePath('/', 'layout');
  back(ret, { msg: 'נשמר' });
}

export async function resetPasswordAction(fd) {
  const me = await requireAdmin();
  const id = Number(fd.get('id'));
  let password = String(fd.get('password') || '');
  if (!password) password = randomBytes(6).toString('base64url') + randomBytes(2).toString('hex');
  if (password.length < 8) back(`/admin/users/${id}`, { err: 'סיסמה — 8 תווים לפחות' });
  if (!me.is_superadmin && (await one(`select is_superadmin from users where id = $1`, [id]))?.is_superadmin) back(`/admin/users/${id}`, { err: 'לא ניתן לאפס סיסמה למנהל מוצר' });
  const u = await one(`update users set password_hash = $1, session_version = session_version + 1 where id = $2 returning id, email, full_name, session_version`, [await hashPassword(password), id]);
  if (!u) back('/admin/users', { err: 'עובד לא נמצא' });
  await audit(me.id, 'reset_password', 'user', id);
  if (u.id === me.id) await startSession(u);
  let mailed = false;
  if (fd.get('send') === 'on') { try { mailed = await sendWelcome(u, password); } catch { mailed = false; } }
  await flashPassword(id, password, mailed);
  back(`/admin/users/${id}`, { msg: 'הסיסמה אופסה · העובד נותק מכל המכשירים' });
}

/* ---------- ערכת נושא ---------- */
export async function saveThemeAction(fd) {
  const me = await requireAdmin();
  const before = await one(`select org_name, primary_h, primary_s, primary_l, logo_updated_at from settings where id = 1`);
  const org = str(fd, 'org_name', 120) || before.org_name;
  const h = Math.round(num(fd.get('primary_h'), before.primary_h, 0, 360));
  const s = Math.round(num(fd.get('primary_s'), before.primary_s, 0, 100));
  const l = Math.round(num(fd.get('primary_l'), before.primary_l, 15, 45)); // מגביל בהירות לניגודיות טקסט לבן
  const file = fd.get('logo');
  if (file && typeof file !== 'string' && file.size) {
    const f = await readUpload(file, { images: true });
    if (f.error) back('/admin/theme', { err: f.error });
    if (f.size > 1024 * 1024) back('/admin/theme', { err: 'לוגו עד 1MB' });
    await q(`update settings set logo_mime = $1, logo_data = $2, logo_updated_at = now() where id = 1`, [f.mime, f.data]);
  }
  if (fd.get('remove_logo') === 'on') await q(`update settings set logo_mime = null, logo_data = null, logo_updated_at = now() where id = 1`);
  await q(`update settings set org_name = $1, primary_h = $2, primary_s = $3, primary_l = $4 where id = 1`, [org, h, s, l]);
  await audit(me.id, 'update', 'theme', 1, { org_name: before.org_name, color: [before.primary_h, before.primary_s, before.primary_l] }, { org_name: org, color: [h, s, l], logo: file?.size ? 'updated' : undefined });
  revalidatePath('/', 'layout');
  back('/admin/theme', { msg: 'ערכת הנושא הוחלה על כל המערכת' });
}

export async function resetThemeAction() {
  const me = await requireAdmin();
  await q(`update settings set primary_h = 150, primary_s = 88, primary_l = 28 where id = 1`);
  await audit(me.id, 'reset', 'theme', 1);
  revalidatePath('/', 'layout');
  back('/admin/theme', { msg: 'הצבעים אופסו לברירת המחדל' });
}

/* ---------- הגדרות שכר ---------- */
export async function saveSettingsAction(fd) {
  const me = await requireAdmin();
  const before = await one(`select ot1_rate, ot2_rate, ot1_hours from settings where id = 1`);
  const ot1 = num(fd.get('ot1_rate'), 1.25, 1, 3);
  const ot2 = num(fd.get('ot2_rate'), 1.5, 1, 3);
  const h1 = num(fd.get('ot1_hours'), 2, 0, 12);
  await q(`update settings set ot1_rate = $1, ot2_rate = $2, ot1_hours = $3 where id = 1`, [ot1, ot2, h1]);
  await audit(me.id, 'update', 'settings', 1, before, { ot1_rate: ot1, ot2_rate: ot2, ot1_hours: h1 });
  revalidatePath('/', 'layout');
  back('/admin/settings/payroll', { msg: 'ההגדרות נשמרו' });
}

// שיוך היררכיה: מנהל ישיר, תפקיד ומחלקה (מעמוד הצוות)
export async function updateTeamMemberAction(fd) {
  const me = await requireAdmin();
  const id = intOrNull(fd.get('id'));
  const before = await one(`select id, full_name, manager_id, job_title, department from users where id = $1`, [id]);
  if (!before) back('/admin/team?tab=assign', { err: 'עובד לא נמצא' });
  let manager = intOrNull(fd.get('manager_id'));
  if (manager) {
    // מונע מעגל: המנהל החדש לא יכול להיות העובד עצמו או מישהו שמתחתיו
    const bad = await one(
      `with recursive sub as (select id from users where id = $1 union select u.id from users u join sub on u.manager_id = sub.id)
       select 1 from sub where id = $2`, [id, manager]);
    if (bad) back('/admin/team?tab=assign', { err: `לא ניתן: זה יוצר מעגל בהיררכיה של ${before.full_name}` });
  }
  const next = { manager_id: manager, job_title: str(fd, 'job_title', 100) || null, department: str(fd, 'department', 100) || null };
  await q(`update users set manager_id = $1, job_title = $2, department = $3 where id = $4`, [next.manager_id, next.job_title, next.department, id]);
  await audit(me.id, 'update_hierarchy', 'user', id, { manager_id: before.manager_id, job_title: before.job_title, department: before.department }, next);
  revalidatePath('/admin/team');
  back('/admin/team?tab=assign', { msg: `עודכן: ${before.full_name}` });
}
