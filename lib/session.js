// משותף ל-middleware (edge) ולשרת — חתימת/אימות טוקן הסשן בלבד
import { SignJWT, jwtVerify } from 'jose';

export const SESSION_COOKIE = 'portal_session';
export const SESSION_DAYS = 30;

function key() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_DEV_SECRET) {
      throw new Error('AUTH_SECRET חסר או קצר מ-32 תווים');
    }
    return new TextEncoder().encode('dev-only-secret-change-me-0123456789abcdef');
  }
  return new TextEncoder().encode(s);
}

export async function signSession(userId, sv = 0) {
  return new SignJWT({ uid: userId, sv })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key());
}

export async function verifySession(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key());
    return typeof payload.uid === 'number' ? payload : null;
  } catch {
    return null;
  }
}
