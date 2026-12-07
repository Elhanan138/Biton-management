'use client';
import { useRef } from 'react';
import { useFormStatus } from 'react-dom';
import Icon from './Icon';

function Btn({ label }) {
  const { pending } = useFormStatus();
  if (label) return <span className={`btn btn-sm ${pending ? 'busy' : ''}`}><Icon name="upload" size={14} />{pending ? 'מעלה…' : label}</span>;
  return <span className={`icon-btn ${pending ? 'busy' : ''}`} title="הוספת קובץ"><Icon name={pending ? 'upload' : 'clip'} size={16} /></span>;
}
// כפתור אייקון להעלאת קובץ — שולח את הטופס מיד עם בחירת הקובץ
export default function QuickUpload({ action, hidden, label }) {
  const ref = useRef(null);
  return (
    <form action={action} ref={ref}>
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label aria-label="הוספת קובץ" style={{ cursor: 'pointer', display: 'inline-flex' }}>
        <input type="file" name="file" hidden onChange={(e) => e.target.files?.length && ref.current.requestSubmit()} />
        <Btn label={label} />
      </label>
    </form>
  );
}
