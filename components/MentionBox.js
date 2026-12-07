'use client';
import { useRef, useState } from 'react';

// שדה תגובה עם תיוג @ — הקלדת @ פותחת רשימת אנשים
export default function MentionBox({ users, name = 'body', placeholder = 'כתוב תגובה… @ לתיוג' }) {
  const ref = useRef(null);
  const [val, setVal] = useState('');
  const [pop, setPop] = useState(null); // {start, query}
  const [idx, setIdx] = useState(0);

  const matches = pop ? users.filter((u) => u.name.includes(pop.query)).slice(0, 6) : [];

  function onChange(e) {
    const v = e.target.value;
    setVal(v);
    const pos = e.target.selectionStart;
    const before = v.slice(0, pos);
    const m = before.match(/(^|\s)@([^\s@]{0,20}(?:\s[^\s@]{0,20})?)$/);
    if (m) { setPop({ start: pos - m[2].length - 1, query: m[2] }); setIdx(0); } else setPop(null);
  }
  function pick(u) {
    const el = ref.current;
    const pos = el.selectionStart;
    const next = val.slice(0, pop.start) + '@' + u.name + ' ' + val.slice(pos);
    setVal(next);
    setPop(null);
    requestAnimationFrame(() => { el.focus(); const p = pop.start + u.name.length + 2; el.setSelectionRange(p, p); });
  }
  function onKey(e) {
    if (!pop || !matches.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => (i + 1) % matches.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => (i - 1 + matches.length) % matches.length); }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(matches[idx]); }
    else if (e.key === 'Escape') setPop(null);
  }
  return (
    <div style={{ position: 'relative', flex: 1 }}>
      <textarea ref={ref} className="input" name={name} value={val} onChange={onChange} onKeyDown={onKey}
        placeholder={placeholder} required style={{ minHeight: 64 }} onBlur={() => setTimeout(() => setPop(null), 150)} />
      {pop && matches.length > 0 && (
        <div className="mention-pop" style={{ bottom: '100%', insetInlineStart: 0, marginBottom: 4 }} role="listbox">
          {matches.map((u, i) => (
            <button type="button" key={u.id} className={i === idx ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); pick(u); }} role="option" aria-selected={i === idx}>
              <span className="avatar" style={{ width: 24, height: 24, fontSize: 11 }}>{u.initials}</span>{u.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
