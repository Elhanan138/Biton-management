import Donut from './Donut';

// תרשימי BI ב-SVG (נטען בשרת, ריחוף עם tooltip). פלטה קטגוריאלית מאומתת בסדר קבוע
export const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const OTHER = '#9ca3af';

// עמודות אופקיות — לקטגוריות (ממוינות, עם תוויות בצד ימין ותווית ערך בקצה)
export function HBars({ data, fmt }) {
  const max = Math.max(...data.map((d) => d.value), 0) || 1;
  return (
    <div className="hbars" role="list">
      {data.map((d) => (
        <div key={d.key} className="hbar" role="listitem" title={`${d.key}: ${fmt(d.value)} (${d.n} רשומות)`}>
          <span className="hbar-l">{d.key}</span>
          <span className="hbar-t"><span className="hbar-f" style={{ width: `${Math.max(1.5, (d.value / max) * 100)}%`, background: d.key === 'אחר' ? OTHER : 'var(--primary)' }} /></span>
          <span className="hbar-v">{fmt(d.value)}</span>
        </div>
      ))}
    </div>
  );
}

// ציר זמן — עמודות או קו, עם 3 קווי רשת עדינים ותוויות מדוללות
export function TimeChart({ data, fmt, line }) {
  const W = 720, H = 240, P = { t: 12, r: 8, b: 28, l: 44 };
  const max = Math.max(...data.map((d) => d.value), 0) || 1;
  const n = data.length, iw = W - P.l - P.r, ih = H - P.t - P.b;
  const x = (i) => P.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1));
  const bw = Math.max(3, Math.min(36, iw / Math.max(n, 1) - 2));
  const xb = (i) => P.l + (i + 0.5) * (iw / n);
  const y = (v) => P.t + ih - (v / max) * ih;
  const step = Math.ceil(n / 8);
  const short = (k) => (k.length === 7 ? k.slice(5) + '/' + k.slice(2, 4) : k.slice(8) + '/' + k.slice(5, 7));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="tchart" role="img" aria-label="תרשים לאורך זמן" style={{ direction: 'ltr' }}>
      {[0, 0.5, 1].map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={y(max * t)} y2={y(max * t)} className="grid" /><text x={P.l - 6} y={y(max * t) + 4} className="ax" textAnchor="end">{fmt(max * t)}</text></g>)}
      {line ? (
        <>
          <path d={`M${data.map((d, i) => `${x(i)},${y(d.value)}`).join('L')}`} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" />
          <path d={`M${x(0)},${y(0)}L${data.map((d, i) => `${x(i)},${y(d.value)}`).join('L')}L${x(n - 1)},${y(0)}Z`} fill="var(--primary)" opacity=".08" />
          {data.map((d, i) => <g key={d.key} className="pt"><rect x={x(i) - iw / n / 2} y={P.t} width={iw / n} height={ih} fill="transparent" /><circle cx={x(i)} cy={y(d.value)} r="4" fill="var(--primary)" stroke="var(--card)" strokeWidth="2" /><title>{`${d.key}: ${fmt(d.value)}`}</title></g>)}
        </>
      ) : data.map((d, i) => (
        <g key={d.key} className="pt"><rect x={xb(i) - bw / 2} y={y(d.value)} width={bw} height={Math.max(0, P.t + ih - y(d.value))} rx="3" fill="var(--primary)" /><title>{`${d.key}: ${fmt(d.value)}`}</title></g>
      ))}
      {data.map((d, i) => i % step === 0 && <text key={d.key} x={line ? x(i) : xb(i)} y={H - 8} className="ax" textAnchor={line && i === 0 ? "start" : line && i === data.length - 1 ? "end" : "middle"}>{short(d.key)}</text>)}
    </svg>
  );
}

// עוגה — עד 7 פרוסות + "אחר", מקרא עם ערך ואחוז
export function Pie({ data, fmt }) {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  const top = sorted.slice(0, 7);
  const rest = sorted.slice(7);
  const parts = rest.length ? [...top, { key: 'אחר', value: rest.reduce((a, d) => a + d.value, 0), n: rest.reduce((a, d) => a + d.n, 0) }] : top;
  const total = parts.reduce((a, d) => a + d.value, 0) || 1;
  const color = (d, i) => (d.key === 'אחר' && rest.length ? OTHER : PALETTE[i]);
  return (
    <div className="bi-pie">
      <Donut parts={parts.map((d, i) => ({ value: d.value, color: color(d, i) }))} center={fmt(total)} label="סה״כ" size={180} stroke={30} />
      <ul className="donut-legend">{parts.map((d, i) => <li key={d.key} title={`${d.n} רשומות`}><span className="dot" style={{ background: color(d, i) }} />{d.key}<b>{fmt(d.value)} <span className="sub" style={{ fontWeight: 400 }}>· {Math.round((d.value / total) * 100)}%</span></b></li>)}</ul>
    </div>
  );
}
