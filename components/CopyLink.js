'use client';
import { useState } from 'react';
import Icon from './Icon';
export default function CopyLink({ url }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className="btn btn-sm" onClick={() => { navigator.clipboard?.writeText(url); setOk(true); setTimeout(() => setOk(false), 1800); }}>
      <Icon name={ok ? 'check' : 'file'} size={14} />{ok ? 'הועתק!' : 'העתקת קישור'}
    </button>
  );
}
