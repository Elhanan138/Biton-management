'use client';
import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  let h = 0, s = 0; const l = (mx + mn) / 2;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}
function hexToHsl(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [h, s, l] = rgbToHsl((n >> 16) & 255, (n >> 8) & 255, n & 255);
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}
function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, '0');
  return `#${f(0)}${f(8)}${f(4)}`;
}
// צבע דומיננטי רווי מהתמונה; כהה ל-L≤34% כדי שטקסט לבן יעמוד ב-AA
function extract(img) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0, 64, 64);
  const d = x.getImageData(0, 0, 64, 64).data;
  const buckets = {};
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
    if (s < 0.25 || l < 0.12 || l > 0.88) continue;
    const k = Math.floor(h / 15);
    const b = (buckets[k] ||= { n: 0, h: 0, s: 0 });
    b.n += 1 + s; b.h += h * (1 + s); b.s += s * (1 + s);
  }
  const best = Object.values(buckets).sort((a, b) => b.n - a.n)[0];
  if (!best) return null;
  return { h: Math.round(best.h / best.n), s: Math.round(Math.min(Math.max((best.s / best.n) * 100, 45), 90)), l: 32 };
}

export default function ThemeEditor({ initial, orgName, logoUrl, action, resetAction }) {
  const [c, setC] = useState(initial);
  const [preview, setPreview] = useState(logoUrl);
  const [note, setNote] = useState('');
  const [remove, setRemove] = useState(false);
  const fileRef = useRef(null);

  // תצוגה חיה על כל המסך
  useEffect(() => {
    const r = document.documentElement.style;
    r.setProperty('--p-h', c.h); r.setProperty('--p-s', c.s + '%'); r.setProperty('--p-l', c.l + '%');
  }, [c]);
  useEffect(() => () => { const r = document.documentElement.style; ['--p-h', '--p-s', '--p-l'].forEach((p) => r.removeProperty(p)); }, []);

  function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.size > 1024 * 1024) { setNote('הלוגו גדול מ-1MB'); e.target.value = ''; return; }
    const url = URL.createObjectURL(f);
    setPreview(url); setRemove(false);
    const img = new Image();
    img.onload = () => {
      const r = extract(img);
      if (r) { setC(r); setNote(`חולץ צבע מהלוגו · hsl(${r.h} ${r.s}% ${r.l}%) · כהה לניגודיות AA`); }
      else setNote('לא נמצא צבע דומיננטי בלוגו — אפשר לבחור ידנית');
    };
    img.src = url;
  }

  const sw = (l) => ({ width: 38, height: 38, borderRadius: '50%', border: '1px solid var(--border)', background: `hsl(${c.h} ${c.s}% ${l}%)` });
  return (
    <form action={action} className="stack">
      <input type="hidden" name="primary_h" value={c.h} />
      <input type="hidden" name="primary_s" value={c.s} />
      <input type="hidden" name="primary_l" value={c.l} />
      <div className="card">
        <div className="card-title"><h2>שם הארגון</h2></div>
        <input className="input" name="org_name" defaultValue={orgName} required style={{ maxWidth: 360 }} />
      </div>
      <div className="card">
        <div className="card-title"><h2>לוגו</h2></div>
        <label className="row" style={{ gap: 14, border: '1px dashed var(--border)', borderRadius: 12, padding: 14, cursor: 'pointer', flexWrap: 'nowrap' }}>
          <span className="brand-logo" style={{ width: 64, height: 64, borderRadius: 14 }}>
            {preview && !remove ? <img src={preview} alt="" /> : <Icon name="upload" size={22} />}
          </span>
          <span><span style={{ fontWeight: 500 }}>העלאת לוגו</span>
            <div className="sub">PNG / JPG / SVG / WebP עד 1MB · הצבעים במערכת יותאמו אליו אוטומטית</div></span>
          <input ref={fileRef} type="file" name="logo" accept="image/png,image/jpeg,image/svg+xml,image/webp" onChange={onFile} style={{ display: 'none' }} />
        </label>
        {logoUrl && (
          <label className="check" style={{ marginTop: 10 }}>
            <input type="checkbox" name="remove_logo" checked={remove} onChange={(e) => { setRemove(e.target.checked); if (fileRef.current) fileRef.current.value = ''; }} />הסרת הלוגו הקיים
          </label>
        )}
        <div className="sub" style={{ marginTop: 10 }}>הלוגו מופיע: בסרגל הצד, במסך ההתחברות, בלשונית הדפדפן, בכותרת דוחות ה-Excel ובמיילים.</div>
      </div>
      <div className="card">
        <div className="card-title"><h2>צבעי המערכת</h2></div>
        <div className="row" style={{ gap: 18, alignItems: 'flex-end' }}>
          <div style={{ textAlign: 'center' }}><div style={sw(c.l)} /><div className="sub" style={{ fontSize: 12 }}>ראשי</div></div>
          <div style={{ textAlign: 'center' }}><div style={sw(c.l - 7)} /><div className="sub" style={{ fontSize: 12 }}>ריחוף</div></div>
          <div style={{ textAlign: 'center' }}><div style={{ ...sw(94), background: `hsl(${c.h} 55% 94%)` }} /><div className="sub" style={{ fontSize: 12 }}>רקע עדין</div></div>
          <label className="field" style={{ marginInlineStart: 'auto' }}><span className="lbl">בחירה ידנית</span>
            <input type="color" value={hslToHex(c.h, c.s, c.l)} onChange={(e) => { const v = hexToHsl(e.target.value); setC({ ...v, l: Math.min(45, Math.max(15, v.l)) }); setNote(''); }}
              style={{ width: 56, height: 38, border: '1px solid var(--border)', borderRadius: 10, background: 'none', padding: 2 }} /></label>
        </div>
        {note && <div className="sub" style={{ marginTop: 10 }}>{note}</div>}
        <div className="row" style={{ marginTop: 14 }}>
          <span className="btn btn-primary" aria-hidden="true">כפתור ראשי</span>
          <span className="chip chip-primary">תגית</span>
          <span className="row" style={{ gap: 6 }}><span className="dot" />במשמרת</span>
        </div>
        <div className="sub" style={{ marginTop: 8, fontSize: 12.5 }}>התצוגה במסך הזה מתעדכנת מיד. השינוי נשמר לכל המשתמשים רק בלחיצה על שמירה.</div>
      </div>
      <div className="row">
        <button className="btn btn-primary btn-lg" type="submit">שמירה והחלה לכל המערכת</button>
        <button className="btn" type="submit" formAction={resetAction} formNoValidate>איפוס לירוק ברירת המחדל</button>
      </div>
    </form>
  );
}
