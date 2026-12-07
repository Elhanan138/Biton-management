import { WEEKDAYS, isoDate } from '@/lib/util';
import Submit from './Submit';

export default function UserForm({ user, action, isNew }) {
  const u = user || {};
  const days = u.work_days || [0, 1, 2, 3, 4];
  const t = (v) => (v ? String(v).slice(0, 5) : '');
  return (
    <form action={action} className="stack">
      {u.id && <input type="hidden" name="id" value={u.id} />}
      <div className="card">
        <div className="card-title"><h2>פרטים אישיים</h2></div>
        <div className="form-grid">
          <div className="field"><label>שם מלא *</label><input className="input" name="full_name" required defaultValue={u.full_name || ''} /></div>
          <div className="field"><label>אימייל (שם משתמש) *</label><input className="input" name="email" type="email" required dir="ltr" defaultValue={u.email || ''} /></div>
          <div className="field"><label>תפקיד</label><input className="input" name="job_title" defaultValue={u.job_title || ''} placeholder="נציג מכירות" /></div>
          <div className="field"><label>טלפון</label><input className="input" name="phone" dir="ltr" defaultValue={u.phone || ''} /></div>
          <div className="field"><label>מדינה</label><input className="input" name="country" defaultValue={u.country || ''} placeholder="ארה״ב" /></div>
          <div className="field"><label>תאריך לידה</label><input className="input" type="date" name="birthday" defaultValue={u.birthday ? isoDate(u.birthday) : ''} /></div>
          <div className="field"><label>תאריך תחילת עבודה</label><input className="input" type="date" name="start_date" defaultValue={u.start_date ? isoDate(u.start_date) : ''} /></div>
        </div>
      </div>

      <div className="card">
        <div className="card-title"><h2>שעות עבודה ושכר</h2></div>
        <div className="form-grid">
          <div className="field"><label>שעת התחלה</label><input className="input" type="time" name="shift_start" defaultValue={t(u.shift_start)} /></div>
          <div className="field"><label>שעת סיום</label><input className="input" type="time" name="shift_end" defaultValue={t(u.shift_end)} /></div>
          <div className="field"><label>תקן שעות ליום (מעליו — שעות נוספות)</label><input className="input" type="number" step="0.1" min="1" max="24" name="daily_hours" defaultValue={u.daily_hours ?? 8.6} /></div>
          <div className="field"><label>תעריף לשעה (₪)</label><input className="input" type="number" step="0.01" min="0" name="hourly_rate" defaultValue={u.hourly_rate ?? 0} /></div>
          <div className="field full"><label>ימי עבודה</label>
            <div className="row" style={{ gap: 12 }}>
              {WEEKDAYS.map((d, i) => (
                <label key={i} className="check"><input type="checkbox" name="work_days" value={i} defaultChecked={days.includes(i)} />{d}</label>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-title"><h2>הרשאות</h2></div>
        <div className="form-grid">
          <div className="field"><label>תפקיד במערכת</label>
            <select className="input" name="role" defaultValue={u.role || 'employee'}>
              <option value="employee">עובד — רואה רק את הנתונים שלו</option>
              <option value="admin">מנהל — רואה ומנהל הכל</option>
            </select></div>
          {!isNew && <label className="check" style={{ alignSelf: 'end', paddingBottom: 8 }}><input type="checkbox" name="active" defaultChecked={u.active !== false} />משתמש פעיל</label>}
          {isNew && (
            <>
              <div className="field"><label>סיסמה ראשונית (ריק = תיווצר אוטומטית)</label><input className="input" name="password" dir="ltr" minLength={8} autoComplete="new-password" /></div>
              <label className="check full"><input type="checkbox" name="send_welcome" />לשלוח לעובד מייל עם פרטי הכניסה</label>
            </>
          )}
        </div>
      </div>
      <div><Submit className="btn btn-primary btn-lg">{isNew ? 'יצירת עובד' : 'שמירה'}</Submit></div>
    </form>
  );
}
