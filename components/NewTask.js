'use client';
import { useEffect, useState } from 'react';
import { createTaskAction } from '@/app/actions/tasks';
import { PRIORITY_LABEL } from '@/lib/util';
import Submit from './Submit';
import Icon from './Icon';
import { DateField } from './DateTime';

// כפתור "משימה חדשה" שפותח חלון עם טופס מלא
export default function NewTask({ back, lists = [], users = [], meId, defList = '', defUser = '', className = 'btn btn-primary', label = 'משימה חדשה' }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const key = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><Icon name="plus" size={17} />{label}</button>
      {open && (
        <div className="modal-back nt-back" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <form action={createTaskAction} className="card nt stack" role="dialog" aria-modal="true" aria-label="משימה חדשה">
            <input type="hidden" name="back" value={back} />
            <input type="hidden" name="stay" value="1" />
            <div className="spread"><h2 style={{ margin: 0, fontSize: 20 }}>משימה חדשה</h2>
              <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="סגירה"><Icon name="x" size={18} /></button></div>
            <div className="field"><label htmlFor="nt-title">מה צריך לעשות?</label>
              <input id="nt-title" className="input" name="title" required autoFocus maxLength={200} placeholder="לדוגמה: להזמין חומרי ניקיון" /></div>
            <div className="field"><label htmlFor="nt-desc">פרטים <span className="sub">(לא חובה)</span></label>
              <textarea id="nt-desc" className="input" name="description" rows={3} /></div>
            <div className="grid2">
              {users.length > 0 && (
                <div className="field"><label htmlFor="nt-user">אחראי</label>
                  <select id="nt-user" className="input" name="assignee_id" defaultValue={defUser || String(meId)}>
                    {users.map((u) => <option key={u.id} value={u.id}>{u.id === meId ? `אני (${u.full_name})` : u.full_name}</option>)}
                  </select></div>
              )}
              <div className="field"><label>תאריך יעד</label><DateField name="due_date" placeholder="ללא תאריך" /></div>
              <div className="field"><label htmlFor="nt-pri">עדיפות</label>
                <select id="nt-pri" className="input" name="priority" defaultValue="medium">
                  {Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select></div>
              {lists.length > 0 && (
                <div className="field"><label htmlFor="nt-list">רשימה</label>
                  <select id="nt-list" className="input" name="topic_id" defaultValue={defList}>
                    <option value="">ללא רשימה</option>
                    {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select></div>
              )}
            </div>
            <div className="row" style={{ gap: 10, marginTop: 4 }}>
              <Submit className="btn btn-primary btn-lg" style={{ flex: 1 }}>יצירת המשימה</Submit>
              <button type="button" className="btn btn-lg" onClick={() => setOpen(false)}>ביטול</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
