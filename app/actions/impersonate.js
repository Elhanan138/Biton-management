'use server';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { one } from '@/lib/db';
import { getRealUser, IMP_COOKIE } from '@/lib/auth';
import { signSession } from '@/lib/session';
import { audit, back, intOrNull } from '@/lib/server';

// כלי התחזות — זמין רק למנהל מוצר (users.is_superadmin)
export async function startImpersonationAction(fd) {
  const real = await getRealUser();
  if (!real?.is_superadmin) back('/', { err: 'אין הרשאה' });
  const t = await one(`select id, full_name, session_version, active from users where id = $1`, [intOrNull(fd.get('user_id'))]);
  if (!t || !t.active || t.id === real.id) back('/admin/users', { err: 'לא ניתן להתחזות למשתמש הזה' });
  const jar = await cookies();
  jar.set(IMP_COOKIE, await signSession(t.id, t.session_version ?? 0), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 4 * 3600 });
  await audit(real.id, 'impersonate_start', 'user', t.id, null, { target: t.full_name });
  revalidatePath('/', 'layout');
  back('/', { msg: `צופה במערכת כ-${t.full_name}` });
}

export async function stopImpersonationAction() {
  const real = await getRealUser();
  const jar = await cookies();
  jar.delete(IMP_COOKIE);
  if (real) await audit(real.id, 'impersonate_stop', 'user', real.id, null, null);
  revalidatePath('/', 'layout');
  back('/admin/users', { msg: 'חזרת לחשבון שלך' });
}
