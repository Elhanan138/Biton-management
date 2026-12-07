'use client';
import { useRef, useState } from 'react';
import Icon from './Icon';
import { emailHtml } from '@/lib/emailTemplate';

// כפתור עין: תצוגה מקדימה של התראה (פעמון + מייל).
// {שם_שדה} בכותרת/בתוכן מוחלף בערך הנוכחי של השדה באותו טופס.
export default function NotifyPreview({ title, body = '', link = '/', recipients, label = 'תצוגה מקדימה של ההתראה' }) {
  const ref = useRef(null);
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('bell');

  function open(e) {
    e.preventDefault();
    const form = ref.current?.closest('form');
    const fill = (s) => s.replace(/\{(\w+)\}/g, (_, k) => {
      const el = form?.elements?.[k];
      let v = el ? (el.tagName === 'SELECT' ? el.options[el.selectedIndex]?.text : el.value) : '';
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) v = v.split('-').reverse().join('/');
      if (/^\d{4}-\d{2}$/.test(v)) v = `${['ינואר','פברואר','מרץ','אפריל','מאי','יוני','יולי','אוגוסט','ספטמבר','אוקטובר','נובמבר','דצמבר'][Number(v.slice(5)) - 1]} ${v.slice(0, 4)}`;
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) v = `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)} ${v.slice(11)}`;
      return v || `[${k}]`;
    });
    const color = getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() || '#167a4a';
    setData({ title: fill(title), body: fill(body), recipients: recipients && fill(recipients), color, org: document.title });
  }

  return (
    <>
      <button ref={ref} type="button" className="icon-btn" onClick={open} title={label} aria-label={label}><Icon name="eye" size={16} /></button>
      {data && (
        <div className="modal-back" onClick={() => setData(null)}>
          <div className="modal card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={label}>
            <div className="spread" style={{ marginBottom: 10 }}>
              <b>{label}</b>
              <button type="button" className="icon-btn" onClick={() => setData(null)} aria-label="סגירה"><Icon name="x" size={16} /></button>
            </div>
            {data.recipients && <div className="sub" style={{ fontSize: 13, marginBottom: 8 }}>נמענים: {data.recipients}</div>}
            <div className="row" style={{ gap: 6, marginBottom: 12 }}>
              <button type="button" className={`chip ${tab === 'bell' ? 'chip-primary' : ''}`} onClick={() => setTab('bell')}><Icon name="bell" size={13} />בפעמון</button>
              <button type="button" className={`chip ${tab === 'mail' ? 'chip-primary' : ''}`} onClick={() => setTab('mail')}><Icon name="send" size={13} />במייל</button>
            </div>
            {tab === 'bell' ? (
              <div className="list-row" style={{ alignItems: 'flex-start', border: '1px solid var(--border)', borderRadius: 10, padding: 12 }}>
                <span className="row" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                  <span className="dot" style={{ marginTop: 8, background: 'var(--primary)' }} />
                  <span><span style={{ fontWeight: 500 }}>{data.title}</span>
                    {data.body && <div className="sub" style={{ whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{data.body}</div>}</span>
                </span>
                <span className="sub" style={{ fontSize: 12 }}>עכשיו</span>
              </div>
            ) : (
              <>
                <div className="sub" style={{ fontSize: 12.5, marginBottom: 6 }}>נושא: {data.title} · {data.org}</div>
                <iframe title="תצוגת מייל" style={{ width: '100%', height: 300, border: '1px solid var(--border)', borderRadius: 10, background: '#fff' }}
                  srcDoc={emailHtml({ org: data.org, color: data.color, logoUrl: '/api/theme/logo', subject: data.title, text: data.body, linkUrl: link ? '#' : '' })} />
                <div className="sub" style={{ fontSize: 12, marginTop: 6 }}>המייל נשלח רק אם הוגדר שירות מייל (Resend)</div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
