'use client';
import { useEffect, useRef, useState } from 'react';

// חלון אישור מעוצב במקום window.confirm. שימוש: await askConfirm('למחוק?')
export function askConfirm(message, opts = {}) {
  return new Promise((resolve) => {
    window.dispatchEvent(new CustomEvent('app-confirm', { detail: { message, ...opts, resolve } }));
  });
}

const DANGER = /מחו?ק|מחיק|להסיר|הסר|לבטל|ביטול|לאפס|איפוס|לצאת/;

export default function ConfirmHost() {
  const [req, setReq] = useState(null);
  const okRef = useRef(null);
  useEffect(() => {
    const on = (e) => setReq(e.detail);
    window.addEventListener('app-confirm', on);
    return () => window.removeEventListener('app-confirm', on);
  }, []);
  useEffect(() => {
    if (!req) return;
    okRef.current?.focus();
    const key = (e) => { if (e.key === 'Escape') done(false); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  if (!req) return null;
  function done(v) { req.resolve(v); setReq(null); }
  const danger = req.danger ?? DANGER.test(req.message);
  const okLabel = req.okLabel || (/מחו?ק|מחיק/.test(req.message) ? 'כן, למחוק' : 'כן, להמשיך');
  return (
    <div className="modal-back cf-back" onMouseDown={(e) => { if (e.target === e.currentTarget) done(false); }}>
      <div className="card cf" role="alertdialog" aria-modal="true" aria-labelledby="cf-msg">
        <div className={`cf-ic ${danger ? 'danger' : ''}`} aria-hidden="true">{danger ? '!' : '?'}</div>
        <p id="cf-msg" className="cf-msg">{req.message}</p>
        <div className="cf-actions">
          <button type="button" ref={okRef} className={`btn ${danger ? 'btn-danger-solid' : 'btn-primary'}`} onClick={() => done(true)}>{okLabel}</button>
          <button type="button" className="btn" onClick={() => done(false)}>ביטול</button>
        </div>
      </div>
    </div>
  );
}

// לחיצה על כפתור שליחה: עוצרים, שואלים, ואם אושר — שולחים את הטופס עם אותו כפתור
export function confirmClick(e, message) {
  const btn = e.currentTarget;
  if (!message || btn.dataset.ok === '1') { delete btn.dataset.ok; return; }
  e.preventDefault();
  askConfirm(message).then((ok) => {
    if (!ok || !btn.form) return;
    btn.dataset.ok = '1';
    btn.form.requestSubmit(btn);
  });
}
