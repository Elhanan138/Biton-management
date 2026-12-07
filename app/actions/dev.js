'use server';
import { revalidatePath } from 'next/cache';
import { q, one } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { audit, back, str, intOrNull, readUpload } from '@/lib/server';
import { DEV_KIND, DEV_STATUS, DEV_PRIORITY } from '@/lib/dev';

// פריטי פיתוח — מנהל מוצר בלבד
async function requirePM() {
  const me = await requireUser();
  if (!me.is_superadmin) back('/', { err: 'אין הרשאה' });
  return me;
}
const ret = (fd, id) => {
  const b = String(fd.get('back') || '/dev');
  const u = new URL(b.startsWith('/dev') ? b : '/dev', 'http://x');
  if (id) u.searchParams.set('item', id);
  return u.pathname + u.search;
};

export async function createDevItemAction(fd) {
  const me = await requirePM();
  const title = str(fd, 'title', 200);
  if (!title) back(ret(fd), { err: 'נושא חובה' });
  const kind = DEV_KIND[fd.get('kind')] ? fd.get('kind') : 'bug';
  const priority = DEV_PRIORITY[fd.get('priority')] ? fd.get('priority') : 'medium';
  const it = await one(`insert into dev_items (title, description, kind, priority, created_by) values ($1,$2,$3,$4,$5) returning id`,
    [title, str(fd, 'description', 10000) || null, kind, priority, me.id]);
  for (const f of fd.getAll('files')) {
    if (!f || typeof f === 'string' || !f.size) continue;
    const up = await readUpload(f);
    if (!up.error) await q(`insert into dev_item_files (item_id, name, mime, size, data, uploaded_by) values ($1,$2,$3,$4,$5,$6)`, [it.id, up.name, up.mime, up.size, up.data, me.id]);
  }
  await audit(me.id, 'create', 'dev_item', it.id, null, { title, kind });
  revalidatePath('/dev');
  back(ret(fd, it.id), { msg: 'הפריט נוצר' });
}

export async function updateDevItemAction(fd) {
  const me = await requirePM();
  const id = intOrNull(fd.get('id'));
  const t = await one(`select * from dev_items where id = $1`, [id]);
  if (!t) back('/dev', { err: 'פריט לא נמצא' });
  const pick = (k, map) => (fd.has(k) && map[fd.get(k)] ? fd.get(k) : t[k]);
  const n = {
    title: fd.has('title') ? str(fd, 'title', 200) || t.title : t.title,
    description: fd.has('description') ? str(fd, 'description', 10000) || null : t.description,
    resolution: fd.has('resolution') ? str(fd, 'resolution', 5000) || null : t.resolution,
    kind: pick('kind', DEV_KIND), status: pick('status', DEV_STATUS), priority: pick('priority', DEV_PRIORITY),
  };
  await q(`update dev_items set title=$1, description=$2, resolution=$3, kind=$4, status=$5, priority=$6, updated_at=now(),
    done_at = case when $5 = 'done' then coalesce(done_at, now()) else null end where id=$7`,
    [n.title, n.description, n.resolution, n.kind, n.status, n.priority, id]);
  await audit(me.id, 'update', 'dev_item', id, { status: t.status }, { status: n.status });
  revalidatePath('/dev');
  back(ret(fd, id), { msg: n.status !== t.status ? `הסטטוס עודכן: ${DEV_STATUS[n.status]}` : 'נשמר' });
}

export async function deleteDevItemAction(fd) {
  const me = await requirePM();
  const id = intOrNull(fd.get('id'));
  const t = await one(`delete from dev_items where id = $1 returning title`, [id]);
  if (t) await audit(me.id, 'delete', 'dev_item', id, t, null);
  revalidatePath('/dev');
  back(ret(fd), { msg: 'הפריט נמחק' });
}

export async function devCommentAction(fd) {
  const me = await requirePM();
  const id = intOrNull(fd.get('id'));
  const body = str(fd, 'body', 5000);
  if (!body) back(ret(fd, id), { err: 'התגובה ריקה' });
  await q(`insert into dev_item_comments (item_id, user_id, body) values ($1,$2,$3)`, [id, me.id, body]);
  await q(`update dev_items set updated_at = now() where id = $1`, [id]);
  back(ret(fd, id), { msg: 'התגובה נוספה' });
}

export async function devFileAction(fd) {
  const me = await requirePM();
  const id = intOrNull(fd.get('id'));
  const del = intOrNull(fd.get('delete'));
  if (del) { await q(`delete from dev_item_files where id = $1`, [del]); back(ret(fd, id), { msg: 'הקובץ נמחק' }); }
  const up = await readUpload(fd.get('file'));
  if (up.error) back(ret(fd, id), { err: up.error });
  await q(`insert into dev_item_files (item_id, name, mime, size, data, uploaded_by) values ($1,$2,$3,$4,$5,$6)`, [id, up.name, up.mime, up.size, up.data, me.id]);
  back(ret(fd, id), { msg: 'הקובץ צורף' });
}
