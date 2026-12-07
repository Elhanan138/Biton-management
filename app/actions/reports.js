'use server';
import { revalidatePath } from 'next/cache';
import { q } from '@/lib/db';
import { requireAdmin } from '@/lib/auth';
import { back, str, intOrNull } from '@/lib/server';

export async function saveReportAction(fd) {
  const me = await requireAdmin();
  const name = str(fd, 'name', 80);
  const query = String(fd.get('query') || '').replace(/^\?/, '').slice(0, 2000);
  if (!name) back(`/admin/reports?${query}`, { err: 'חסר שם לדוח' });
  await q(`insert into saved_reports (user_id, name, query) values ($1,$2,$3)`, [me.id, name, query]);
  revalidatePath('/admin/reports');
  back(`/admin/reports?${query}`, { msg: `הדוח "${name}" נשמר` });
}

export async function deleteReportAction(fd) {
  const me = await requireAdmin();
  await q(`delete from saved_reports where id = $1 and user_id = $2`, [intOrNull(fd.get('id')), me.id]);
  revalidatePath('/admin/reports');
  back('/admin/reports', { msg: 'הדוח השמור נמחק' });
}
