import ExcelJS from 'exceljs';
import { getCurrentUser } from '@/lib/auth';
import { one } from '@/lib/db';
import { teamMonth } from '@/lib/attendance';
import { validMonth, monthLabel, fmtTime, round2 } from '@/lib/util';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function hslToArgb(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, '0');
  return ('FF' + f(0) + f(8) + f(4)).toUpperCase();
}
const hrs = (h) => round2(h);

export async function GET(req) {
  const me = await getCurrentUser();
  if (!me || me.role !== 'admin') return new Response('forbidden', { status: 403 });
  const url = new URL(req.url);
  const month = validMonth(url.searchParams.get('month'));
  const which = url.searchParams.get('user') || 'all';
  const s = await one(`select * from settings where id = 1`);
  let rows = await teamMonth(month, s);
  if (which !== 'all') rows = rows.filter((r) => String(r.user.id) === which);
  if (!rows.length) return new Response('not found', { status: 404 });

  const color = hslToArgb(s.primary_h, s.primary_s, s.primary_l);
  const wb = new ExcelJS.Workbook();
  wb.creator = s.org_name;
  wb.created = new Date();
  let logoId = null;
  if (s.logo_data && /image\/(png|jpeg)/.test(s.logo_mime)) {
    logoId = wb.addImage({ base64: s.logo_data, extension: s.logo_mime.includes('png') ? 'png' : 'jpeg' });
  }
  const p1 = Math.round(Number(s.ot1_rate) * 100), p2 = Math.round(Number(s.ot2_rate) * 100);

  const titleRows = (ws, subtitle, cols) => {
    ws.mergeCells(1, 1, 1, cols);
    ws.getCell(1, 1).value = `${s.org_name} · ${subtitle}`;
    ws.getCell(1, 1).font = { bold: true, size: 14, color: { argb: color } };
    ws.getRow(1).height = 30;
    ws.mergeCells(2, 1, 2, cols);
    ws.getCell(2, 1).value = `דוח שעות ${monthLabel(month)} · הופק ${new Date().toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem' })}`;
    ws.getCell(2, 1).font = { color: { argb: 'FF666666' } };
    if (logoId !== null) ws.addImage(logoId, { tl: { col: cols - 0.9, row: 0.1 }, ext: { width: 60, height: 36 } });
  };
  const styleHeader = (row) => {
    row.eachCell((c) => {
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
      c.alignment = { horizontal: 'center', vertical: 'middle' };
    });
    row.height = 22;
  };

  if (which === 'all') {
    const ws = wb.addWorksheet('סיכום', { views: [{ rightToLeft: true, state: 'frozen', ySplit: 4 }] });
    const head = ['עובד', 'תפקיד', 'ימים', 'סה״כ שעות', 'רגילות', `נוספות ${p1}%`, `נוספות ${p2}%`, 'תעריף לשעה', 'שכר מחושב'];
    titleRows(ws, 'סיכום חודשי', head.length);
    ws.getRow(4).values = head; styleHeader(ws.getRow(4));
    for (const r of rows) {
      ws.addRow([r.user.full_name, r.user.job_title || '', r.total.days, hrs(r.total.hours), hrs(r.total.regular), hrs(r.total.ot1), hrs(r.total.ot2), Number(r.rate), r.total.pay]);
    }
    const last = ws.rowCount;
    const tr = ws.addRow(['סה״כ', '', { formula: `SUM(C5:C${last})` }, { formula: `SUM(D5:D${last})` }, { formula: `SUM(E5:E${last})` }, { formula: `SUM(F5:F${last})` }, { formula: `SUM(G5:G${last})` }, '', { formula: `SUM(I5:I${last})` }]);
    tr.font = { bold: true };
    ws.columns.forEach((c, i) => { c.width = [22, 18, 8, 12, 12, 13, 13, 13, 15][i]; });
    ['D', 'E', 'F', 'G'].forEach((c) => (ws.getColumn(c).numFmt = '0.00'));
    ['H', 'I'].forEach((c) => (ws.getColumn(c).numFmt = '₪#,##0.00'));
  }

  for (const r of rows) {
    const name = r.user.full_name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28) || `עובד ${r.user.id}`;
    const ws = wb.addWorksheet(wb.getWorksheet(name) ? `${name} ${r.user.id}` : name, { views: [{ rightToLeft: true, state: 'frozen', ySplit: 4 }] });
    const head = ['תאריך', 'כניסות–יציאות', 'סה״כ שעות', 'רגילות', `נוספות ${p1}%`, `נוספות ${p2}%`, 'שכר'];
    titleRows(ws, r.user.full_name, head.length);
    ws.getRow(4).values = head; styleHeader(ws.getRow(4));
    for (const d of r.days) {
      const [y, m, dd] = d.day.split('-');
      ws.addRow([`${dd}/${m}/${y}`, d.shifts.map((x) => `${fmtTime(x.clock_in)}–${fmtTime(x.clock_out)}`).join(', '), hrs(d.hours), hrs(d.regular), hrs(d.ot1), hrs(d.ot2), d.pay]);
    }
    const last = ws.rowCount;
    const sum = (c) => (r.days.length ? { formula: `SUM(${c}5:${c}${last})` } : 0);
    const tr = ws.addRow(['סה״כ', `${r.total.days} ימים`, sum('C'), sum('D'), sum('E'), sum('F'), sum('G')]);
    tr.font = { bold: true };
    ws.addRow([]);
    ws.addRow(['תעריף לשעה', Number(r.rate)]);
    ws.addRow(['תקן יומי (שעות)', Number(r.user.daily_hours)]);
    if (r.openCount) ws.addRow(['הערה', `${r.openCount} משמרות פתוחות לא נכללו`]);
    ws.columns.forEach((c, i) => { c.width = [13, 34, 12, 12, 13, 13, 14][i]; });
    ['C', 'D', 'E', 'F'].forEach((c) => (ws.getColumn(c).numFmt = '0.00'));
    ws.getColumn('G').numFmt = '₪#,##0.00';
  }

  const buf = await wb.xlsx.writeBuffer();
  const fname = which === 'all' ? `דוח שעות ${month}.xlsx` : `דוח שעות ${rows[0].user.full_name} ${month}.xlsx`;
  return new Response(buf, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fname)}`,
      'Cache-Control': 'no-store',
    },
  });
}
