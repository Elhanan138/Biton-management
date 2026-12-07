'use server';
import { randomBytes } from 'crypto';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q, one } from '@/lib/db';
import { requireAdmin, hashPassword, startSession } from '@/lib/auth';
import { audit, back, str, intOrNull } from '@/lib/server';

const validInvite = (token) => one(`select * from invites where token = $1 and not revoked and expires_at > now() and uses < max_uses`, [token]);

export async function createInviteAction(fd) {
  const me = await requireAdmin();
  const role = fd.get('role') === 'admin' ? 'admin' : 'employee';
  const days = Math.min(30, Math.max(1, intOrNull(fd.get('days')) || 7));
  const uses = Math.min(50, Math.max(1, intOrNull(fd.get('uses')) || 1));
  const token = randomBytes(18).toString('base64url');
  await q(`insert into invites (token, role, max_uses, expires_at, note, created_by) values ($1,$2,$3, now() + ($4 || ' days')::interval, $5, $6)`,
    [token, role, uses, String(days), str(fd, 'note', 120) || null, me.id]);
  await audit(me.id, 'create', 'invite', null, null, { role, uses, days });
  revalidatePath('/admin/users');
  back('/admin/users', { msg: 'קישור ההזמנה נוצר — העתיקו ושלחו' });
}

export async function revokeInviteAction(fd) {
  const me = await requireAdmin();
  await q(`update invites set revoked = true where token = $1`, [String(fd.get('token') || '')]);
  await audit(me.id, 'revoke', 'invite', null, null, null);
  revalidatePath('/admin/users');
  back('/admin/users', { msg: 'הקישור בוטל' });
}

// הרשמה דרך קישור הזמנה
export async function joinAction(fd) {
  const token = String(fd.get('token') || '');
  const err = (m) => redirect(`/join/${encodeURIComponent(token)}?err=${encodeURIComponent(m)}`);
  const inv = await validInvite(token);
  if (!inv) err('הקישור אינו בתוקף — בקשו קישור חדש');
  const full_name = str(fd, 'full_name', 120);
  const email = str(fd, 'email', 200).toLowerCase();
  const password = String(fd.get('password') || '');
  if (!full_name || !/^\S+@\S+\.\S+$/.test(email)) err('יש למלא שם מלא ואימייל תקין');
  if (password.length < 8) err('סיסמה — 8 תווים לפחות');
  if (await one(`select 1 from users where lower(email) = $1`, [email])) err('כבר קיים משתמש עם האימייל הזה — התחברו בעמוד הכניסה');
  const claimed = await one(`update invites set uses = uses + 1 where token = $1 and not revoked and expires_at > now() and uses < max_uses returning role`, [token]);
  if (!claimed) err('הקישור אינו בתוקף — בקשו קישור חדש');
  const u = await one(`insert into users (email, password_hash, full_name, role, phone) values ($1,$2,$3,$4,$5) returning id, session_version`,
    [email, await hashPassword(password), full_name, claimed.role, str(fd, 'phone', 40) || null]);
  await audit(u.id, 'create', 'user', u.id, null, { email, role: claimed.role, via: 'invite' });
  await startSession(u);
  redirect('/?msg=' + encodeURIComponent(`ברוכים הבאים, ${full_name.split(' ')[0]}!`));
}
