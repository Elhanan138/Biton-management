'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// שדות ששומרים אוטומטית: שליחת הטופס עם שינוי (בשדה טקסט — ביציאה מהשדה)
const submit = (e) => e.target.form?.requestSubmit();
export function AutoInput({ selectAll, ...props }) { return <input {...props} onFocus={selectAll ? (e) => e.target.select() : undefined} onChange={props.type === 'date' ? submit : undefined} onBlur={props.type === 'date' ? undefined : (e) => { if (e.target.value !== e.target.defaultValue) submit(e); }} />; }
export function AutoTextarea(props) { return <textarea {...props} onBlur={(e) => { if (e.target.value !== e.target.defaultValue) submit(e); }} />; }

// סגירת חלון ב-Escape
export function EscClose({ href }) {
  const r = useRouter();
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape' && !document.querySelector('.modal-back')) r.push(href, { scroll: false }); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [href, r]);
  return null;
}
