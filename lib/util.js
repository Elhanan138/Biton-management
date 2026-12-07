export const TZ = 'Asia/Jerusalem';

const dtf = (opts) => new Intl.DateTimeFormat('he-IL', { timeZone: TZ, ...opts });
const fTime = dtf({ hour: '2-digit', minute: '2-digit', hour12: false });
const fDate = dtf({ day: '2-digit', month: '2-digit', year: 'numeric' });
const fDay = dtf({ weekday: 'short', day: 'numeric', month: 'numeric' });
const fLong = dtf({ weekday: 'long', day: 'numeric', month: 'long' });
const fDT = dtf({ day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

export const fmtTime = (d) => (d ? fTime.format(new Date(d)) : '—');
export const fmtDate = (d) => (d ? fDate.format(new Date(d)) : '—');
export const fmtDay = (d) => (d ? fDay.format(new Date(d)) : '—');
export const fmtLong = (d) => fLong.format(d ? new Date(d) : new Date());
export const fmtDateTime = (d) => (d ? fDT.format(new Date(d)) : '—');

// תאריך (ללא שעה) מה-DB → dd/mm/yyyy בלי זליגת אזורי זמן
export function fmtPlainDate(v) {
  if (!v) return '—';
  const s = typeof v === 'string' ? v.slice(0, 10) : isoDate(v);
  const [y, m, d] = s.split('-');
  return `${d}/${m}/${y}`;
}
export function isoDate(v) {
  if (!v) return '';
  if (typeof v === 'string') return v.slice(0, 10);
  const d = new Date(v);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

// חלקי תאריך/שעה לפי שעון ישראל
export function tzParts(d = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
    }).formatToParts(new Date(d)).map((x) => [x.type, x.value])
  );
  return { y: p.year, m: p.month, d: p.day, hh: p.hour === '24' ? '00' : p.hour, mm: p.minute };
}
export const todayIso = () => { const p = tzParts(); return `${p.y}-${p.m}-${p.d}`; };
export const currentMonth = () => { const p = tzParts(); return `${p.y}-${p.m}`; };
export const toLocalInput = (d) => { if (!d) return ''; const p = tzParts(d); return `${p.y}-${p.m}-${p.d}T${p.hh}:${p.mm}`; };

// "2026-12-07T09:30" בשעון ישראל → Date (UTC)
export function fromLocalInput(s) {
  if (!s || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s)) return null;
  const asUtc = new Date(s + ':00Z');
  const p = tzParts(asUtc);
  const shown = new Date(`${p.y}-${p.m}-${p.d}T${p.hh}:${p.mm}:00Z`);
  return new Date(asUtc.getTime() - (shown.getTime() - asUtc.getTime()));
}

export function validMonth(m) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(m || '') ? m : currentMonth();
}
export function shiftMonth(m, delta) {
  let [y, mo] = m.split('-').map(Number);
  mo += delta;
  while (mo < 1) { mo += 12; y--; }
  while (mo > 12) { mo -= 12; y++; }
  return `${y}-${String(mo).padStart(2, '0')}`;
}
const MONTHS = ['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'];
export const monthLabel = (m) => { const [y, mo] = m.split('-'); return `${MONTHS[Number(mo) - 1]} ${y}`; };

export const hoursBetween = (a, b) => (new Date(b) - new Date(a)) / 3600000;
export function fmtHours(h) {
  const n = Number(h) || 0;
  const hh = Math.floor(n);
  const mm = Math.round((n - hh) * 60);
  return mm === 60 ? `${hh + 1}:00` : `${hh}:${String(mm).padStart(2, '0')}`;
}
export const fmtMoney = (n) => new Intl.NumberFormat('he-IL', { style: 'currency', currency: 'ILS', maximumFractionDigits: 2 }).format(Number(n) || 0);
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// חישוב שעות נוספות ליום: עד threshold רגילות, ot1_hours הבאות ב-ot1_rate, השאר ב-ot2_rate
export function splitDay(hours, threshold, s) {
  const t = Number(threshold) || 8.6;
  const o1max = Number(s.ot1_hours) || 2;
  const regular = Math.min(hours, t);
  const ot1 = Math.min(Math.max(hours - t, 0), o1max);
  const ot2 = Math.max(hours - t - o1max, 0);
  return { regular, ot1, ot2 };
}

export const ROLE_LABEL = { admin: 'מנהל', employee: 'עובד' };
export const STATUS_LABEL = { not_started: 'טרם התחיל', in_progress: 'בטיפול', stuck: 'תקוע', done: 'הושלם' };
export const STATUS_CHIP = { not_started: '', in_progress: 'chip-info', stuck: 'chip-danger', done: 'chip-success' };
export const PRIORITY_LABEL = { low: 'נמוכה', medium: 'בינונית', high: 'גבוהה', urgent: 'דחופה' };
export const PRIORITY_CHIP = { low: '', medium: '', high: 'chip-warning', urgent: 'chip-danger' };
export const LIST_COLORS = { neutral: 'אפור', primary: 'ראשי', info: 'כחול', warning: 'כתום', destructive: 'אדום' };
export const REQ_LABEL = { pending: 'ממתין', approved: 'אושר', rejected: 'נדחה' };
export const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

export const fileSize = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
export const initials = (name = '') => name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('');
