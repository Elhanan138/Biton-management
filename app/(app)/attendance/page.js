import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { getSettings } from '@/lib/server';
import { getOpenShift, monthShifts, summarize } from '@/lib/attendance';
import { validMonth, fmtDay, fmtTime, fmtHours, fmtMoney, toLocalInput, hoursBetween, todayIso, WEEKDAYS, REQ_LABEL } from '@/lib/util';
import { requestCorrectionAction, adminSaveShiftAction, adminDeleteShiftAction } from '@/app/actions/attendance';
import ClockCard from '@/components/ClockCard';
import MonthNav from '@/components/MonthNav';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';

export default async function AttendancePage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const s = await getSettings();
  const isAdmin = me.role === 'admin';
  const month = validMonth(sp.month);
  let target = me;
  if (isAdmin && sp.user && Number(sp.user) !== me.id) {
    target = await one(`select id, full_name, role, hourly_rate, daily_hours, shift_start, shift_end, work_days, job_title from users where id = $1`, [Number(sp.user)]);
    if (!target) target = me;
  }
  const self = target.id === me.id;
  const extra = self ? '' : `&user=${target.id}`;
  const backTo = `/attendance?month=${month}${extra}`;
  const shifts = await monthShifts(target.id, month);
  const sum = summarize(shifts, target, s);
  const open = self ? await getOpenShift(me.id) : null;
  const today = todayIso();
  const todayClosed = shifts.filter((x) => x.day === today && x.clock_out).reduce((a, x) => a + hoursBetween(x.clock_in, x.clock_out), 0);
  const pendingIds = new Set(shifts.filter((x) => x.last_req === 'pending').map((x) => x.id));
  const users = isAdmin ? await q(`select id, full_name from users where active order by full_name`) : [];
  const editable = isAdmin; // מנהל עורך ישירות; עובד מגיש בקשה
  const showPay = isAdmin;

  const rows = [];
  for (const sh of shifts) rows.push(sh);

  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div>
          <h1>{self ? 'הנוכחות שלי' : `נוכחות · ${target.full_name}`}</h1>
          <div className="sub">
            תקן יומי {Number(target.daily_hours)} ש׳
            {target.shift_start && ` · ${String(target.shift_start).slice(0, 5)}–${String(target.shift_end || '').slice(0, 5)}`}
            {target.work_days?.length ? ` · ימים ${target.work_days.map((d) => WEEKDAYS[d]).join(' ')}` : ''}
          </div>
        </div>
        <div className="row">
          {isAdmin && (
            <form className="row" style={{ gap: 6 }}>
              <input type="hidden" name="month" value={month} />
              <select className="input" name="user" defaultValue={target.id} style={{ width: 170 }}>
                {users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
              </select>
              <button className="btn btn-sm">הצג</button>
            </form>
          )}
          <MonthNav month={month} base="/attendance" extra={extra} />
        </div>
      </div>

      {self && <div style={{ marginBottom: 14 }}><ClockCard open={open} todayClosedHours={todayClosed} backTo={backTo} /></div>}

      <div className={`grid ${showPay ? 'g4' : 'g3'}`} style={{ marginBottom: 14 }}>
        <div className="kpi"><div className="l">סה״כ שעות</div><div className="v">{fmtHours(sum.total.hours)}</div></div>
        <div className="kpi"><div className="l">ימי עבודה</div><div className="v">{sum.total.days}</div></div>
        <div className="kpi"><div className="l">שעות נוספות</div><div className="v">{fmtHours(sum.total.ot1 + sum.total.ot2)}</div></div>
        {showPay && <div className="kpi"><div className="l">שכר מחושב</div><div className="v">{fmtMoney(sum.total.pay)}</div></div>}
      </div>

      <div className="card">
        <div className="card-title">
          <h2>פירוט משמרות</h2>
          <details className="inline">
            <summary className="btn btn-sm"><Icon name="plus" size={15} />{editable ? 'הוספת משמרת' : 'דיווח משמרת חסרה'}</summary>
            <ShiftForm mode={editable ? 'admin' : 'request'} userId={target.id} backTo={backTo} />
          </details>
        </div>
        {shifts.length === 0 ? <div className="empty">אין משמרות בחודש זה</div> : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>יום</th><th>כניסה</th><th>יציאה</th><th>משך</th><th></th></tr></thead>
              <tbody>
                {rows.map((sh) => (
                  <tr key={sh.id}>
                    <td>{fmtDay(sh.clock_in)}{sh.note && <div className="sub" style={{ fontSize: 12 }}>{sh.note}</div>}</td>
                    <td>{fmtTime(sh.clock_in)}</td>
                    <td>{sh.clock_out ? fmtTime(sh.clock_out) : <span className="chip chip-primary">פתוחה</span>}</td>
                    <td>{sh.clock_out ? fmtHours(hoursBetween(sh.clock_in, sh.clock_out)) : '—'}</td>
                    <td style={{ textAlign: 'end' }}>
                      {pendingIds.has(sh.id) && !editable ? <span className="chip chip-warning">{REQ_LABEL.pending}</span> : (
                        <details className="inline">
                          <summary className="btn btn-sm btn-ghost"><Icon name="edit" size={15} />{editable ? 'עריכה' : 'בקשת תיקון'}</summary>
                          <ShiftForm mode={editable ? 'admin' : 'request'} shift={sh} userId={target.id} backTo={backTo} />
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {sum.days.length > 0 && (
        <div className="card">
          <div className="card-title"><h2>סיכום יומי</h2>{isAdmin && <a className="btn btn-sm" href={`/api/reports/excel?month=${month}&user=${target.id}`}><Icon name="download" size={15} />Excel</a>}</div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>יום</th><th>שעות</th><th>רגילות</th><th>נוספות {Math.round(Number(s.ot1_rate) * 100)}%</th><th>נוספות {Math.round(Number(s.ot2_rate) * 100)}%</th>{showPay && <th>שכר</th>}</tr></thead>
              <tbody>
                {sum.days.map((d) => (
                  <tr key={d.day}><td>{fmtDay(d.day + 'T12:00:00Z')}</td><td>{fmtHours(d.hours)}</td><td>{fmtHours(d.regular)}</td><td>{fmtHours(d.ot1)}</td><td>{fmtHours(d.ot2)}</td>{showPay && <td>{fmtMoney(d.pay)}</td>}</tr>
                ))}
              </tbody>
              <tfoot><tr><td>סה״כ</td><td>{fmtHours(sum.total.hours)}</td><td>{fmtHours(sum.total.regular)}</td><td>{fmtHours(sum.total.ot1)}</td><td>{fmtHours(sum.total.ot2)}</td>{showPay && <td>{fmtMoney(sum.total.pay)}</td>}</tr></tfoot>
            </table>
          </div>
        </div>
      )}
      {!isAdmin && <p className="sub" style={{ marginTop: 12 }}>תיקונים נשלחים לאישור המנהל. אפשר לעקוב ב<Link href="/requests" style={{ color: 'var(--primary)' }}>הבקשות שלי</Link>.</p>}
    </>
  );
}

function ShiftForm({ mode, shift, userId, backTo }) {
  const admin = mode === 'admin';
  return (
    <form action={admin ? adminSaveShiftAction : requestCorrectionAction} className="card" style={{ marginTop: 8, textAlign: 'start', minWidth: 260 }}>
      <input type="hidden" name="back" value={backTo} />
      {shift && <input type="hidden" name="shift_id" value={shift.id} />}
      {admin && !shift && <input type="hidden" name="user_id" value={userId} />}
      <div className="form-grid">
        <div className="field"><label>כניסה</label><input className="input" type="datetime-local" name="clock_in" required defaultValue={toLocalInput(shift?.clock_in)} /></div>
        <div className="field"><label>יציאה</label><input className="input" type="datetime-local" name="clock_out" required={!admin} defaultValue={toLocalInput(shift?.clock_out)} /></div>
        {admin
          ? <div className="field full"><label>הערה</label><input className="input" name="note" defaultValue={shift?.note || ''} /></div>
          : <div className="field full"><label>סיבה</label><input className="input" name="reason" required placeholder="שכחתי לסמן יציאה" /></div>}
      </div>
      <div className="row" style={{ marginTop: 10, justifyContent: 'space-between' }}>
        <Submit>{admin ? 'שמירה' : 'שליחה לאישור'}</Submit>
        {admin && shift && (
          <Submit formAction={adminDeleteShiftAction} className="btn btn-sm btn-danger" confirm="למחוק את המשמרת?"><Icon name="trash" size={15} />מחיקה</Submit>
        )}
      </div>
    </form>
  );
}
