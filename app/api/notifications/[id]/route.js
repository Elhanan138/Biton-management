import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { one } from '@/lib/db';

export const dynamic = 'force-dynamic';

// פתיחת התראה: מסמן כנקראה ומעביר לקישור שלה
export async function GET(req, { params }) {
  const me = await getCurrentUser();
  if (!me) return NextResponse.redirect(new URL('/login', req.url));
  const { id } = await params;
  const n = await one(`update notifications set read_at = coalesce(read_at, now()) where id = $1 and user_id = $2 returning link`, [Number(id) || 0, me.id]);
  const link = n?.link && n.link.startsWith('/') && !n.link.startsWith('//') ? n.link : '/notifications';
  return NextResponse.redirect(new URL(link, req.url));
}
