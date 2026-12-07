import { deliverDueReminders } from '@/lib/server';

// Vercel Cron — גיבוי לשליחת תזכורות גם כשאף אחד לא פותח את הפורטל
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return new Response('unauthorized', { status: 401 });
  const n = await deliverDueReminders();
  return Response.json({ sent: n });
}
