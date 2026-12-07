'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

// בוררי תאריך ושעה בעברית — אחידים בכל הדפדפנים (במקום ה-input של הדפדפן שמציג mm/dd/yyyy או AM/PM)
// הערך שנשלח בטופס זהה לפורמט הסטנדרטי: YYYY-MM-DD / HH:MM / YYYY-MM-DDTHH:MM / YYYY-MM

const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const todayIso = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
const valid = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s + 'T12:00:00'));

export function prettyDate(s) {
  if (!valid(s)) return '';
  const d = new Date(s + 'T12:00:00');
  const rel = { [todayIso()]: 'היום', [addDays(todayIso(), 1)]: 'מחר', [addDays(todayIso(), -1)]: 'אתמול' }[s];
  const base = `${d.getDate()} ב${MONTHS[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
  return `${rel ? rel + ', ' : `יום ${DAYS[d.getDay()]}, `}${base}`;
}

// "7/12", "7/12/26", "07.12.2026" → ISO
function parseTyped(t) {
  const m = String(t).trim().match(/^(\d{1,2})[./\-\s](\d{1,2})(?:[./\-\s](\d{2,4}))?$/);
  if (!m) return null;
  let y = m[3] ? Number(m[3]) : new Date().getFullYear();
  if (y < 100) y += 2000;
  const s = iso(y, Number(m[2]), Number(m[1]));
  const d = new Date(s + 'T12:00:00');
  return d.getDate() === Number(m[1]) && d.getMonth() + 1 === Number(m[2]) ? s : null;
}
function parseTime(t) {
  const s = String(t).trim().replace(/[^\d:]/g, '');
  let h, m;
  if (/^\d{1,2}:\d{1,2}$/.test(s)) [h, m] = s.split(':').map(Number);
  else if (/^\d{3,4}$/.test(s)) { h = Number(s.slice(0, -2)); m = Number(s.slice(-2)); }
  else if (/^\d{1,2}$/.test(s)) { h = Number(s); m = 0; }
  else return null;
  return h < 24 && m < 60 ? `${pad(h)}:${pad(m)}` : null;
}

function useOutside(ref, open, close) {
  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (!ref.current?.contains(e.target)) close(); };
    const k = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('mousedown', h); document.addEventListener('keydown', k, true);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k, true); };
  }, [open, close, ref]);
}

function DatePicker({ value, onChange, placeholder = 'בחירת תאריך', clearable = true, quick = true }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(null); // טקסט בעריכה
  const base = valid(value) ? value : todayIso();
  const [view, setView] = useState({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) });
  useOutside(ref, open, () => setOpen(false));
  useEffect(() => { if (valid(value)) setView({ y: Number(value.slice(0, 4)), m: Number(value.slice(5, 7)) }); }, [value]);

  const pick = (s) => { onChange(s); setOpen(false); setText(null); };
  const first = new Date(view.y, view.m - 1, 1).getDay();
  const days = new Date(view.y, view.m, 0).getDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const move = (d) => setView(({ y, m }) => { m += d; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } return { y, m }; });
  const today = todayIso();

  return (
    <div className="dt" ref={ref}>
      <div className="input dt-input" onClick={() => setOpen(true)}>
        <Icon name="calendar" size={15} />
        <input
          value={text ?? prettyDate(value)}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => { if (text !== null) { const p = text.trim() ? parseTyped(text) : ''; if (p !== null) onChange(p); setText(null); } }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); setOpen(false); } }}
          aria-label={placeholder}
        />
        {clearable && value && <button type="button" className="dt-clear" onClick={(e) => { e.stopPropagation(); pick(''); }} aria-label="ניקוי"><Icon name="x" size={13} /></button>}
      </div>
      {open && (
        <div className="dt-pop" role="dialog" aria-label="לוח שנה">
          <div className="spread" style={{ marginBottom: 6 }}>
            <button type="button" className="icon-btn" onClick={() => move(-1)} aria-label="חודש קודם"><Icon name="arrowR" size={16} /></button>
            <b style={{ fontSize: 14 }}>{MONTHS[view.m - 1]} {view.y}</b>
            <button type="button" className="icon-btn" onClick={() => move(1)} aria-label="חודש הבא"><Icon name="arrowL" size={16} /></button>
          </div>
          <div className="dt-grid">
            {DAYS.map((d) => <span key={d} className="dt-dow">{d}</span>)}
            {cells.map((d, i) => {
              if (!d) return <span key={'e' + i} />;
              const s = iso(view.y, view.m, d);
              return <button type="button" key={s} className={`dt-day${s === value ? ' on' : ''}${s === today ? ' today' : ''}`} onClick={() => pick(s)}>{d}</button>;
            })}
          </div>
          {quick && (
            <div className="row" style={{ gap: 4, marginTop: 8, flexWrap: 'wrap' }}>
              <button type="button" className="chip" onClick={() => pick(today)}>היום</button>
              <button type="button" className="chip" onClick={() => pick(addDays(today, 1))}>מחר</button>
              <button type="button" className="chip" onClick={() => pick(addDays(today, 7))}>בעוד שבוע</button>
              {clearable && <button type="button" className="chip" onClick={() => pick('')}>ללא תאריך</button>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const SLOTS = Array.from({ length: 48 }, (_, i) => `${pad(Math.floor(i / 2))}:${i % 2 ? '30' : '00'}`);
function TimePicker({ value, onChange, placeholder = 'שעה' }) {
  const ref = useRef(null);
  const listRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(null);
  useOutside(ref, open, () => setOpen(false));
  useEffect(() => {
    if (open && listRef.current) {
      const target = value || '08:00';
      const el = listRef.current.querySelector(`[data-t="${target.slice(0, 3)}${Number(target.slice(3)) < 30 ? '00' : '30'}"]`);
      if (el) listRef.current.scrollTop = el.offsetTop - 60;
    }
  }, [open, value]);
  return (
    <div className="dt dt-time" ref={ref}>
      <div className="input dt-input" onClick={() => setOpen(true)}>
        <Icon name="clock" size={15} />
        <input value={text ?? (value || '')} placeholder={placeholder} inputMode="numeric" dir="ltr" style={{ textAlign: 'right' }}
          onFocus={() => setOpen(true)} onChange={(e) => setText(e.target.value)}
          onBlur={() => { if (text !== null) { const p = text.trim() ? parseTime(text) : ''; if (p !== null) onChange(p); setText(null); } }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); setOpen(false); } }}
          aria-label={placeholder} />
      </div>
      {open && (
        <div className="dt-pop dt-times" ref={listRef}>
          {SLOTS.map((s) => <button type="button" key={s} data-t={s} className={`dt-slot${s === value ? ' on' : ''}`} onClick={() => { onChange(s); setText(null); setOpen(false); }}>{s}</button>)}
        </div>
      )}
    </div>
  );
}

// שדה ערך נסתר שהדפדפן כן בודק עליו required
function Hidden({ name, value, required, innerRef }) {
  return <input ref={innerRef} className="dt-value" name={name} value={value} required={required} onChange={() => {}} tabIndex={-1} aria-hidden="true" />;
}
function useAutoSubmit(value, auto) {
  const ref = useRef(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (auto) ref.current?.form?.requestSubmit();
  }, [value, auto]);
  return ref;
}

export function DateField({ name, defaultValue = '', required, autoSubmit, placeholder, clearable = !required }) {
  const [v, setV] = useState(defaultValue || '');
  const ref = useAutoSubmit(v, autoSubmit);
  return <><DatePicker value={v} onChange={setV} placeholder={placeholder} clearable={clearable} /><Hidden name={name} value={v} required={required} innerRef={ref} /></>;
}

export function TimeField({ name, defaultValue = '', required, placeholder }) {
  const [v, setV] = useState(defaultValue || '');
  return <><TimePicker value={v} onChange={setV} placeholder={placeholder} /><Hidden name={name} value={v} required={required} /></>;
}

export function DateTimeField({ name, defaultValue = '', required }) {
  const [d, setD] = useState((defaultValue || '').slice(0, 10));
  const [t, setT] = useState((defaultValue || '').slice(11, 16));
  const value = d && t ? `${d}T${t}` : '';
  return (
    <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
      <div style={{ flex: 1.6, minWidth: 0 }}><DatePicker value={d} onChange={(x) => { setD(x); if (x && !t) setT('09:00'); }} clearable={!required} /></div>
      <div style={{ flex: 1, minWidth: 0 }}><TimePicker value={t} onChange={setT} /></div>
      <Hidden name={name} value={value} required={required} />
    </div>
  );
}

export function MonthField({ name, defaultValue = '', required }) {
  const now = new Date();
  const [y, setY] = useState(defaultValue ? Number(defaultValue.slice(0, 4)) : now.getFullYear());
  const [m, setM] = useState(defaultValue ? Number(defaultValue.slice(5, 7)) : now.getMonth() + 1);
  const years = Array.from({ length: 7 }, (_, i) => now.getFullYear() - 5 + i);
  return (
    <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
      <select className="input" value={m} onChange={(e) => setM(Number(e.target.value))} aria-label="חודש" style={{ flex: 1.4 }}>{MONTHS.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select>
      <select className="input" value={y} onChange={(e) => setY(Number(e.target.value))} aria-label="שנה" style={{ flex: 1 }}>{years.map((x) => <option key={x} value={x}>{x}</option>)}</select>
      <Hidden name={name} value={`${y}-${pad(m)}`} required={required} />
    </div>
  );
}
