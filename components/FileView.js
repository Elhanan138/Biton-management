'use client';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import Icon from './Icon';

const Body = dynamic(() => import('./FileViewerBody'), { ssr: false, loading: () => <div className="fv-msg"><span className="spinner" />טוען צפייה…</div> });

// לחיצה פותחת צפייה במסמך בתוך המערכת (PDF, Word, Excel, תמונות, טקסט); הורדה מתוך החלון
export default function FileView({ src, name = 'קובץ', mime = '', className, style, title, children }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', k); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [open]);
  const dl = src.split('?')[0];
  return (
    <>
      <button type="button" className={`fv-trigger ${className || ''}`} style={style} title={title || `צפייה: ${name}`} onClick={() => setOpen(true)}>{children}</button>
      {open && (
        <div className="fv" role="dialog" aria-modal="true" aria-label={`צפייה: ${name}`} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="fv-win">
            <div className="fv-head">
              <Icon name="file" size={16} /><b className="fv-name" title={name}>{name}</b>
              <a className="btn btn-sm btn-primary" href={dl} download><Icon name="download" size={14} /><span className="hide-sm">הורדה</span></a>
              <a className="icon-btn" href={`${dl}?view=1`} target="_blank" rel="noreferrer" title="פתיחה בלשונית חדשה"><Icon name="share" size={15} /></a>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="סגירה"><Icon name="x" size={18} /></button>
            </div>
            <div className="fv-body"><Body src={dl} name={name} mime={mime} /></div>
          </div>
        </div>
      )}
    </>
  );
}
