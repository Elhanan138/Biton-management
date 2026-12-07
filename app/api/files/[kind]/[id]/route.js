import { getCurrentUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { getVisibleTask } from '@/lib/tasks';
import { fileResponse, audit } from '@/lib/server';

export const dynamic = 'force-dynamic';

// הורדת קבצים — כל סוג נבדק מול הרשאות המשתמש בצד השרת
export async function GET(req, { params }) {
  const me = await getCurrentUser();
  if (!me) return new Response('unauthorized', { status: 401 });
  const { kind, id } = await params;
  const nid = Number(id);
  if (!Number.isInteger(nid)) return new Response('bad request', { status: 400 });
  const inline = new URL(req.url).searchParams.get('view') === '1';

  if (kind === 'task') {
    const f = await one(`select * from task_attachments where id = $1`, [nid]);
    if (!f || !(await getVisibleTask(me, f.task_id))) return new Response('not found', { status: 404 });
    return fileResponse(f, { inline });
  }
  if (kind === 'document') {
    const f = await one(`select * from documents where id = $1`, [nid]);
    if (!f) return new Response('not found', { status: 404 });
    return fileResponse(f, { inline });
  }
  if (kind === 'payslip') {
    const f = await one(`select * from payslips where id = $1`, [nid]);
    if (!f || (me.role !== 'admin' && f.user_id !== me.id)) return new Response('not found', { status: 404 });
    await audit(me.id, 'download', 'payslip', f.id, null, { user_id: f.user_id, period: f.period });
    return fileResponse(f, { inline });
  }
  if (kind === 'dev') {
    const f = me.is_superadmin ? await one(`select * from dev_item_files where id = $1`, [nid]) : null;
    if (!f) return new Response('not found', { status: 404 });
    return fileResponse(f, { inline });
  }
  return new Response('not found', { status: 404 });
}
