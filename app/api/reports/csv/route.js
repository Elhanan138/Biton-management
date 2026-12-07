import { getCurrentUser } from '@/lib/auth';
import { SOURCES, resolveRange, applyFilters } from '@/lib/bi';

export const dynamic = 'force-dynamic';

// ייצוא CSV של הדוח הנוכחי (כולל סינונים) — נפתח ב-Excel בעברית תקינה
export async function GET(req) {
  const me = await getCurrentUser();
  if (!me || me.role !== 'admin') return new Response('forbidden', { status: 403 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const src = SOURCES[sp.src];
  if (!src || (src.pm && !me.is_superadmin)) return new Response('not found', { status: 404 });
  const { from, to } = resolveRange(sp);
  const rows = applyFilters(await src.load(from, to), src, sp);
  const keys = Object.keys(src.fields);
  const esc = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = '﻿' + [keys.map((k) => esc(src.fields[k].label)).join(','), ...rows.map((r) => keys.map((k) => esc(r[k])).join(','))].join('\r\n');
  return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="report-${sp.src}-${from}_${to}.csv"` } });
}
