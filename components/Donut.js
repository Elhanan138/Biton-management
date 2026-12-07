// פאי/דונאט SVG קל (כמו TasksDonut ב-Blossom) — בלי תלויות
export default function Donut({ parts, center, label, size = 84, stroke = 12 }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  let off = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={stroke} />
        {parts.map((p, i) => {
          const len = (p.value / total) * c;
          const el = len > 0 && <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={p.color} strokeWidth={stroke} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-off} />;
          off += len; return el;
        })}
      </svg>
      <div className="donut-c"><b>{center}</b>{label && <span>{label}</span>}</div>
    </div>
  );
}
