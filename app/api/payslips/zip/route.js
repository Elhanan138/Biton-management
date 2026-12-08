import JSZip from 'jszip';
import { getCurrentUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { audit } from '@/lib/server';

export const dynamic = 'force-dynamic';

// הורדת כל התלושים של שנה אחת כקובץ ZIP — עובד: רק שלו; מנהל: של עובד נבחר
export async function GET(req) {
  const me = await getCurrentUser();
  if (!me) return new Response('unauthorized', { status: 401 });
  const sp = new URL(req.url).searchParams;
  const year = String(sp.get('year') || '');
  if (!/^\d{4}$/.test(year)) return new Response('bad request', { status: 400 });
  const userId = me.role === 'admin' && Number(sp.get('user')) ? Number(sp.get('user')) : me.id;
  const rows = await q(`select id, period, name, data from payslips where user_id = $1 and period like $2 order by period`, [userId, `${year}-%`]);
  if (!rows.length) return new Response('not found', { status: 404 });
  const zip = new JSZip();
  for (const r of rows) {
    const ext = (String(r.name).match(/\.[a-z0-9]{1,5}$/i) || ['.pdf'])[0];
    zip.file(`תלוש ${r.period}${ext}`, Buffer.from(r.data, 'base64'));
  }
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  await audit(me.id, 'download', 'payslip', null, null, { user_id: userId, year, zip: true });
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Length': String(buf.length),
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`תלושי שכר ${year}.zip`)}`,
      'Cache-Control': 'private, no-store',
    },
  });
}
