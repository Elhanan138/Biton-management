'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import Icon from './Icon';

// עדכון פרמטר ב-URL בלי לאבד פוקוס (סינון חי כמו ב-Blossom)
function useSetParam() {
  const router = useRouter(), sp = useSearchParams(), path = usePathname();
  return (k, v) => {
    const n = new URLSearchParams(sp);
    if (v) n.set(k, v); else n.delete(k);
    n.delete('task');
    router.replace(path + (n.size ? `?${n}` : ''), { scroll: false });
  };
}

export function SearchBox({ name = 'q', placeholder = 'חיפוש…' }) {
  const sp = useSearchParams();
  const set = useSetParam();
  const [v, setV] = useState(sp.get(name) || '');
  const t = useRef();
  useEffect(() => { setV(sp.get(name) || ''); }, [sp, name]);
  return (
    <label className="search-box">
      <Icon name="search" size={15} />
      <input value={v} placeholder={placeholder} aria-label={placeholder}
        onChange={(e) => { const x = e.target.value; setV(x); clearTimeout(t.current); t.current = setTimeout(() => set(name, x.trim()), 300); }} />
      {v && <button type="button" aria-label="ניקוי חיפוש" onClick={() => { setV(''); set(name, ''); }}><Icon name="x" size={13} /></button>}
    </label>
  );
}

export function ParamSelect({ name, label, options, value, empty = '' }) {
  const set = useSetParam();
  return (
    <label className="fsel"><span>{label}</span>
      <select className="input" value={value} onChange={(e) => set(name, e.target.value === empty ? '' : e.target.value)}>
        {options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </label>
  );
}
