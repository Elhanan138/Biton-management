'use server';
import { revalidatePath } from 'next/cache';
import { q } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { back } from '@/lib/server';
import { WIDGETS, resolveLayout } from '@/lib/portal';

export async function savePortalLayoutAction(fd) {
  const me = await requireUser();
  if (fd.get('reset')) {
    await q(`update users set portal_layout = null where id = $1`, [me.id]);
    revalidatePath('/');
    back('/?edit=1', { msg: 'הפריסה אופסה' });
  }
  const cur = resolveLayout(me.portal_layout, me.role === 'admin');
  let order = cur.map((w) => w.id);
  const mv = String(fd.get('move') || '').split(':');
  const i = order.indexOf(mv[0]);
  const j = i + Number(mv[1] || 0);
  if (i >= 0 && j >= 0 && j < order.length && i !== j) [order[i], order[j]] = [order[j], order[i]];
  const valid = new Set(WIDGETS.map((w) => w.id));
  const L = { v: 2, order, hidden: [], span: {}, limit: {} };
  for (const w of cur) {
    if (fd.get(`show_${w.id}`) !== 'on') L.hidden.push(w.id);
    if (['full', 'wide', 'half'].includes(fd.get(`span_${w.id}`))) L.span[w.id] = fd.get(`span_${w.id}`);
    const n = parseInt(fd.get(`limit_${w.id}`), 10);
    if (w.limit && n >= 1 && n <= 30) L.limit[w.id] = n;
  }
  L.order = L.order.filter((id) => valid.has(id));
  await q(`update users set portal_layout = $1::jsonb where id = $2`, [JSON.stringify(L), me.id]);
  revalidatePath('/');
  back('/?edit=1', { msg: 'הפריסה נשמרה' });
}
