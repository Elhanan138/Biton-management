import { deliverDueReminders } from '@/lib/server';
import { runCustomNotifs } from '@/lib/customNotifs';

// Vercel Cron — גיבוי לשליחת תזכורות גם כשאף אחד לא פותח את הפורטל
export async function GET(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) return new Response('unauthorized', { status: 401 });
  const n = await deliverDueReminders();
  const custom = await runCustomNotifs();
  return Response.json({ sent: n, custom });
}
