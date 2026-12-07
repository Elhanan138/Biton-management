'use client';
import { useState } from 'react';
import Icon from './Icon';

// בחירת קובץ בעברית (במקום "Choose File / No file chosen" של הדפדפן)
export default function FileInput({ name = 'file', accept, required, style }) {
  const [file, setFile] = useState(null);
  return (
    <label className="file-in" style={style}>
      <input type="file" name={name} accept={accept} required={required} onChange={(e) => setFile(e.target.files?.[0] || null)} />
      <span className="btn btn-sm"><Icon name="clip" size={14} />בחירת קובץ</span>
      <span className="sub file-name">{file ? `${file.name} · ${(file.size / 1024 / 1024).toFixed(1)}MB` : 'לא נבחר קובץ'}</span>
    </label>
  );
}
