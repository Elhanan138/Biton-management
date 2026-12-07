import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import bcrypt from 'bcryptjs';
import { one } from './db';
import { SESSION_COOKIE, SESSION_DAYS, signSession, verifySession } from './session';

const USER_COLS = `id, email, full_name, role, job_title, phone, country, birthday, start_date,
  hourly_rate, daily_hours, shift_start, shift_end, work_days, active, session_version, portal_layout, is_superadmin`;
export const IMP_COOKIE = 'portal_imp';

export const getCurrentUser = cache(async () => {
  const jar = await cookies();
  const payload = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!payload) return null;
  const u = await one(`select ${USER_COLS} from users where id = $1`, [payload.uid]);
  if (!u || !u.active || (payload.sv ?? 0) !== u.session_version) return null;
  // התחזות: רק מנהל מוצר, ורק כשעוגיית ההתחזות חתומה ותקפה
  if (u.is_superadmin) {
    const imp = await verifySession(jar.get(IMP_COOKIE)?.value);
    if (imp && imp.uid !== u.id) {
      const t = await one(`select ${USER_COLS} from users where id = $1`, [imp.uid]);
      if (t && t.active && (imp.sv ?? 0) === t.session_version) return { ...t, is_superadmin: false, impersonator: { id: u.id, full_name: u.full_name } };
    }
  }
  return u;
});

// המשתמש האמיתי (גם בזמן התחזות)
export async function getRealUser() {
  const jar = await cookies();
  const payload = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!payload) return null;
  const u = await one(`select ${USER_COLS} from users where id = $1`, [payload.uid]);
  return u && u.active && (payload.sv ?? 0) === u.session_version ? u : null;
}

export async function requireUser() {
  const u = await getCurrentUser();
  if (!u) redirect('/login');
  return u;
}

export async function requireAdmin() {
  const u = await requireUser();
  if (u.role !== 'admin') redirect('/?err=' + encodeURIComponent('אין הרשאה לעמוד זה'));
  return u;
}

export async function startSession(user) {
  const token = await signSession(user.id, user.session_version ?? 0);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DAYS * 24 * 3600,
  });
}

export async function endSession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(IMP_COOKIE);
}

export const hashPassword = (pw) => bcrypt.hash(pw, 10);
export const checkPassword = (pw, hash) => bcrypt.compare(pw, hash);
