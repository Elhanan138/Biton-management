'use server';
import { redirect } from 'next/navigation';
import { one, q } from '@/lib/db';
import { startSession, endSession, hashPassword, checkPassword, requireUser } from '@/lib/auth';
import { audit, back, str } from '@/lib/server';

export async function loginAction(fd) {
  const email = str(fd, 'email', 200).toLowerCase();
  const password = String(fd.get('password') || '');
  const u = await one(`select id, password_hash, active, session_version from users where lower(email) = $1`, [email]);
  if (!u || !u.active || !(await checkPassword(password, u.password_hash))) {
    redirect('/login?err=' + encodeURIComponent('אימייל או סיסמה שגויים'));
  }
  await startSession(u);
  await audit(u.id, 'login', 'user', u.id);
  redirect('/');
}

export async function logoutAction() {
  await endSession();
  redirect('/login');
}

// הקמה ראשונה: יצירת מנהל ראשון — רק כשאין אף משתמש במערכת
export async function setupAction(fd) {
  const c = await one(`select count(*)::int as n from users`);
  if (c.n > 0) redirect('/login');
  const full_name = str(fd, 'full_name', 120);
  const email = str(fd, 'email', 200).toLowerCase();
  const password = String(fd.get('password') || '');
  const org = str(fd, 'org_name', 120);
  if (!full_name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) {
    redirect('/setup?err=' + encodeURIComponent('יש למלא שם, אימייל תקין וסיסמה של 8 תווים לפחות'));
  }
  const u = await one(
    `insert into users (email, password_hash, full_name, role) values ($1,$2,$3,'admin') returning id, session_version`,
    [email, await hashPassword(password), full_name]
  );
  if (org) await q(`update settings set org_name = $1 where id = 1`, [org]);
  await audit(u.id, 'create', 'user', u.id, null, { email, role: 'admin', via: 'setup' });
  await startSession(u);
  redirect('/');
}

export async function changePasswordAction(fd) {
  const me = await requireUser();
  const cur = String(fd.get('current') || '');
  const next = String(fd.get('next') || '');
  const row = await one(`select password_hash from users where id = $1`, [me.id]);
  if (!(await checkPassword(cur, row.password_hash))) back('/profile', { err: 'הסיסמה הנוכחית שגויה' });
  if (next.length < 8) back('/profile', { err: 'סיסמה חדשה — 8 תווים לפחות' });
  const u = await one(
    `update users set password_hash = $1, session_version = session_version + 1 where id = $2 returning id, session_version`,
    [await hashPassword(next), me.id]
  );
  await audit(me.id, 'change_password', 'user', me.id);
  await startSession(u);
  back('/profile', { msg: 'הסיסמה עודכנה' });
}
