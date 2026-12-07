import { requireUser } from '@/lib/auth';
import { fmtPlainDate, initials, ROLE_LABEL, WEEKDAYS } from '@/lib/util';
import { changePasswordAction } from '@/app/actions/auth';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';

export default async function ProfilePage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const row = (l, v) => <div className="list-row"><span className="sub">{l}</span><span>{v || '—'}</span></div>;
  return (
    <>
      <Flash sp={sp} />
      <div className="page-head"><div className="row" style={{ gap: 12 }}><span className="avatar" style={{ width: 52, height: 52, fontSize: 18 }}>{initials(me.full_name)}</span>
        <div><h1>{me.full_name}</h1><div className="sub">{me.job_title || ROLE_LABEL[me.role]}</div></div></div></div>
      <div className="grid g2 collapse" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-title"><h2>הפרטים שלי</h2></div>
          {row('אימייל', <span dir="ltr">{me.email}</span>)}
          {row('טלפון', me.phone)}
          {row('מדינה', me.country)}
          {row('תאריך לידה', me.birthday && fmtPlainDate(me.birthday))}
          {row('תחילת עבודה', me.start_date && fmtPlainDate(me.start_date))}
          {row('שעות עבודה', me.shift_start ? `${String(me.shift_start).slice(0, 5)}–${String(me.shift_end || '').slice(0, 5)}` : `${Number(me.daily_hours)} ש׳ ביום`)}
          {row('ימי עבודה', (me.work_days || []).map((d) => WEEKDAYS[d]).join(' '))}
          <p className="sub" style={{ marginBottom: 0 }}>לעדכון פרטים פנה למנהל המערכת.</p>
        </div>
        <form action={changePasswordAction} className="card stack">
          <div className="card-title" style={{ marginBottom: 0 }}><h2>שינוי סיסמה</h2></div>
          <div className="field"><label>סיסמה נוכחית</label><input className="input" type="password" name="current" required dir="ltr" autoComplete="current-password" /></div>
          <div className="field"><label>סיסמה חדשה (8 תווים לפחות)</label><input className="input" type="password" name="next" required minLength={8} dir="ltr" autoComplete="new-password" /></div>
          <div><Submit>עדכון סיסמה</Submit></div>
        </form>
      </div>
    </>
  );
}
