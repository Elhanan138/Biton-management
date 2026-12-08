import Link from 'next/link';
import { DateTimeField } from '@/components/DateTime';
import { requireUser } from '@/lib/auth';
import { one, q } from '@/lib/db';
import { getSettings } from '@/lib/server';
import { getOpenShift, monthShifts, summarize, isMonthLocked } from '@/lib/attendance';
import { validMonth, fmtDay, fmtTime, fmtHours, fmtMoney, fmtPlainDate, toLocalInput, hoursBetween, todayIso, WEEKDAYS, REQ_LABEL } from '@/lib/util';
import { requestCorrectionAction, adminSaveShiftAction, adminDeleteShiftAction } from '@/app/actions/attendance';
import ClockCard from '@/components/ClockCard';
import LiveTimer from '@/components/LiveTimer';
import MonthNav from '@/components/MonthNav';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import Pager from '@/components/Pager';
import { paginate } from '@/lib/paging';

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
  const locked = await isMonthLocked(month);
  const editable = isAdmin; // מנהל עורך ישירות; עובד מגיש בקשה
  const showPay = isAdmin;

  const pg = paginate(shifts, sp.page);
  const rows = pg.items;
  const dpg = paginate(sum.days, sp.dp);
  const pend = await q(`select id, req_clock_in, req_clock_out, reason, shift_id from correction_requests where user_id = $1 and status = 'pending' order by created_at desc`, [target.id]);

  // לוח חודשי: מצב כל יום
  const [yy, mm] = month.split('-').map(Number);
  const nDays = new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  const firstDow = new Date(Date.UTC(yy, mm - 1, 1)).getUTCDay();
  const wd = (target.work_days || [0, 1, 2, 3, 4]).map(Number);
  const daily = Number(target.daily_hours || 0);
  const byDay = new Map(sum.days.map((d) => [d.day, d]));
  const openDays = new Set(shifts.filter((x) => !x.clock_out).map((x) => x.day));
  const pendDays = new Set([...shifts.filter((x) => x.last_req === 'pending').map((x) => x.day), ...pend.map((r) => toLocalInput(r.req_clock_in).slice(0, 10))]);
  const dayIso = (n) => `${month}-${String(n).padStart(2, '0')}`;
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  let workDaysInMonth = 0;
  for (let n = 1; n <= nDays; n++) {
    const iso = dayIso(n), dow = (firstDow + n - 1) % 7, isWork = wd.includes(dow);
    if (isWork) workDaysInMonth++;
    const h = byDay.get(iso)?.hours || 0;
    let k = 'none';
    if (openDays.has(iso) && iso < today) k = 'miss';
    else if (openDays.has(iso)) k = 'live';
    else if (h > 0) k = daily && h < daily * 0.9 ? 'part' : 'full';
    else if (!isWork) k = 'off';
    else if (iso < today) k = 'miss';
    cells.push({ n, iso, h, k, pend: pendDays.has(iso), today: iso === today });
  }
  const required = workDaysInMonth * daily;
  const hPct = required ? Math.min(100, Math.round((sum.total.hours / required) * 100)) : 0;
  const days = cells.filter(Boolean);
  const sel = /^\d{4}-\d{2}-\d{2}$/.test(sp.day || '') && sp.day.startsWith(month) ? sp.day
    : today.startsWith(month) ? today : (days.filter((c) => c.h > 0).pop()?.iso || dayIso(1));
  const selCell = days.find((c) => c.iso === sel);
  const selShifts = shifts.filter((x) => x.day === sel);
  const selPend = pend.filter((r) => toLocalInput(r.req_clock_in).slice(0, 10) === sel);
  const selDate = new Date(sel + 'T12:00:00Z');
  const weekDays = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(selDate); d.setUTCDate(d.getUTCDate() - d.getUTCDay() + i);
    const iso = d.toISOString().slice(0, 10);
    if (wd.includes(i) || byDay.get(iso)) weekDays.push({ iso, label: WEEKDAYS[i], h: byDay.get(iso)?.hours || 0 });
  }
  const weekMax = Math.max(daily * 1.2, ...weekDays.map((w) => w.h), 1);
  const KIND = { full: 'יום מלא', part: 'יום חלקי', miss: 'חסר', live: 'במשמרת', off: 'לא יום עבודה', none: '' };
  const dayHref = (iso) => `/attendance?month=${month}${extra}&day=${iso}`;
  const defIn = `${sel}T${String(target.shift_start || '08:00').slice(0, 5)}`;
  const defOut = target.shift_end ? `${sel}T${String(target.shift_end).slice(0, 5)}` : '';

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

      <div className="grid g4 att-kpis" style={{ marginBottom: 14 }}>
        <div className="kpi"><div className="l">שעות החודש</div><div className="v">{fmtHours(sum.total.hours)}{required > 0 && <span className="sub"> / {fmtHours(required)}</span>}</div>{required > 0 && <div className="progress" style={{ marginTop: 6 }}><span style={{ width: `${hPct}%`, background: 'var(--primary)' }} /></div>}</div>
        <div className="kpi"><div className="l">ימי עבודה</div><div className="v">{sum.total.days}</div><div className="sub">מתוך {workDaysInMonth} ימי עבודה בחודש</div></div>
        <div className="kpi"><div className="l">שעות נוספות</div><div className="v">{fmtHours(sum.total.ot1 + sum.total.ot2)}</div>{sum.total.ot2 > 0 && <div className="sub">מהן {fmtHours(sum.total.ot2)} ב-150%</div>}</div>
        {showPay
          ? <div className="kpi"><div className="l">שכר מחושב</div><div className="v">{fmtMoney(sum.total.pay)}</div>{pend.length > 0 && <div className="sub" style={{ color: 'var(--warning)' }}>{pend.length} בקשות תיקון ממתינות</div>}</div>
          : <Link href="/requests" className="kpi" style={{ color: 'inherit' }}><div className="l">בקשות פתוחות</div><div className="v">{pend.length}</div><div className="sub">{pend.length ? 'ממתינות לאישור המנהל' : 'אין בקשות ממתינות'}</div></Link>}
      </div>

      <div className="att-grid">
        <section className="card" style={{ margin: 0 }}>
          <div className="card-title">
            <h2>לוח חודשי</h2>
            <div className="cal-legend sub"><span><i className="k-full" />מלא</span><span><i className="k-part" />חלקי</span><span><i className="k-miss" />חסר</span><span><i className="k-pend" />ממתין לאישור</span></div>
          </div>
          <div className="cal">
            {WEEKDAYS.map((d) => <div key={d} className="cal-dow">{d}</div>)}
            {cells.map((c, i) => c ? (
              <Link key={c.iso} href={dayHref(c.iso)} scroll={false} className={`cal-d k-${c.k}${c.iso === sel ? ' sel' : ''}${c.today ? ' today' : ''}`} aria-label={`${c.n} — ${KIND[c.k] || 'אין נתונים'}${c.h ? `, ${fmtHours(c.h)} שעות` : ''}`}>
                <b>{c.n}</b><span>{c.k === 'live' ? 'עכשיו' : c.h ? fmtHours(c.h) : c.k === 'miss' ? 'חסר' : ''}</span>
                {c.pend && <i className="pend-dot" />}
              </Link>
            ) : <div key={'e' + i} />)}
          </div>
        </section>

        <section className="card" style={{ margin: 0 }}>
          <div className="card-title"><h2>{fmtDay(sel + 'T12:00:00Z')}</h2>{selCell && KIND[selCell.k] && <span className={`chip ${selCell.k === 'miss' ? 'chip-danger' : selCell.k === 'full' ? 'chip-success' : selCell.k === 'live' ? 'chip-primary' : ''}`}>{KIND[selCell.k]}</span>}</div>
          {selShifts.length === 0 ? <div className="sub" style={{ padding: '6px 0 10px' }}>לא נרשמה משמרת ביום הזה</div> : selShifts.map((sh) => (
            <div key={sh.id} className="list-row" style={{ alignItems: 'flex-start' }}>
              <div>
                <b>{fmtTime(sh.clock_in)} – {sh.clock_out ? fmtTime(sh.clock_out) : <span style={{ color: sh.day < today ? 'var(--destructive)' : 'var(--primary)' }}>{sh.day < today ? 'יציאה לא נרשמה' : 'במשמרת עכשיו'}</span>}</b>
                {sh.note && <div className="sub">{sh.note}</div>}
              </div>
              <span className="sub">{sh.clock_out ? fmtHours(hoursBetween(sh.clock_in, sh.clock_out)) : sh.day === today ? <LiveTimer since={sh.clock_in} seconds={false} /> : ''}</span>
            </div>
          ))}
          {(selPend.length > 0 || selShifts.some((x) => x.last_req === 'pending')) && (
            <div className="alert alert-warning" style={{ margin: '10px 0' }}>
              <b>בקשת תיקון ממתינה לאישור</b>
              {selPend.map((r) => <div key={r.id} className="sub">ביקשת {fmtTime(r.req_clock_in)}–{fmtTime(r.req_clock_out)} · {r.reason}</div>)}
            </div>
          )}
          {!locked && sel <= today && (
            <details className="inline" style={{ display: 'block', marginTop: 10 }}>
              <summary className="btn" style={{ width: '100%' }}><Icon name="edit" size={16} />{editable ? 'עריכה / הוספת משמרת ליום הזה' : 'בקשת תיקון ליום הזה'}</summary>
              <ShiftForm mode={editable ? 'admin' : 'request'} shift={selShifts.length === 1 ? selShifts[0] : null} userId={target.id} backTo={dayHref(sel)} defIn={defIn} defOut={defOut} />
            </details>
          )}
          {weekDays.length > 0 && (
            <div className="wk">
              <div className="spread"><b>השבוע</b><span className="sub">{fmtHours(weekDays.reduce((a, w) => a + w.h, 0))}{daily ? ` / ${fmtHours(daily * wd.length)} ש׳` : ''}</span></div>
              <div className="wk-bars">
                {weekDays.map((w) => (
                  <Link key={w.iso} href={w.iso.startsWith(month) ? dayHref(w.iso) : `/attendance?month=${w.iso.slice(0, 7)}${extra}&day=${w.iso}`} scroll={false} className={`wk-b${w.iso === sel ? ' sel' : ''}`} title={`${w.label} · ${fmtHours(w.h)}`}>
                    <span className={w.h > daily && daily ? 'ot' : ''} style={{ height: `${Math.max(4, (w.h / weekMax) * 100)}%` }} />
                    <em>{w.label}</em>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      <div className="card">
        <div className="card-title">
          <h2>כל המשמרות בחודש</h2>
          {locked ? <span className="chip chip-warning"><Icon name="lock" size={12} /> החודש נעול לשכר</span> : <details className="inline">
            <summary className="btn btn-sm"><Icon name="plus" size={15} />{editable ? 'הוספת משמרת' : 'דיווח משמרת חסרה'}</summary>
            <ShiftForm mode={editable ? 'admin' : 'request'} userId={target.id} backTo={backTo} defIn={defIn} defOut={defOut} />
          </details>}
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
                      {locked ? null : pendingIds.has(sh.id) && !editable ? <span className="chip chip-warning">{REQ_LABEL.pending}</span> : (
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
        <Pager p={pg} path="/attendance" params={sp} unit="משמרות" />
      </div>

      {showPay && sum.days.length > 0 && (
        <div className="card">
          <div className="card-title"><h2>סיכום יומי</h2>{isAdmin && <a className="btn btn-sm" href={`/api/reports/excel?month=${month}&user=${target.id}`}><Icon name="download" size={15} />Excel</a>}</div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>יום</th><th>שעות</th><th>רגילות</th>{showPay && <th>שכר</th>}</tr></thead>
              <tbody>
                {dpg.items.map((d) => (
                  <tr key={d.day}><td>{fmtDay(d.day + 'T12:00:00Z')}</td><td>{fmtHours(d.hours)}</td><td>{fmtHours(d.regular)}</td>{showPay && <td>{fmtMoney(d.pay)}</td>}</tr>
                ))}
              </tbody>
              <tfoot><tr><td>סה״כ החודש</td><td>{fmtHours(sum.total.hours)}</td><td>{fmtHours(sum.total.regular)}</td>{showPay && <td>{fmtMoney(sum.total.pay)}</td>}</tr></tfoot>
            </table>
          </div>
          <Pager p={dpg} path="/attendance" params={sp} name="dp" unit="ימים" />
        </div>
      )}
      {!isAdmin && <p className="sub" style={{ marginTop: 12 }}>תיקונים נשלחים לאישור המנהל. אפשר לעקוב ב<Link href="/requests" style={{ color: 'var(--primary)' }}>הבקשות שלי</Link>.</p>}
    </>
  );
}

function ShiftForm({ mode, shift, userId, backTo, defIn = '', defOut = '' }) {
  const admin = mode === 'admin';
  return (
    <form action={admin ? adminSaveShiftAction : requestCorrectionAction} className="card" style={{ marginTop: 8, textAlign: 'start', minWidth: 260 }}>
      <input type="hidden" name="back" value={backTo} />
      {shift && <input type="hidden" name="shift_id" value={shift.id} />}
      {admin && !shift && <input type="hidden" name="user_id" value={userId} />}
      <div className="form-grid">
        <div className="field"><label>כניסה</label><DateTimeField name="clock_in" required defaultValue={shift ? toLocalInput(shift.clock_in) : defIn} /></div>
        <div className="field"><label>יציאה</label><DateTimeField name="clock_out" required={!admin} defaultValue={shift ? toLocalInput(shift.clock_out) : defOut} /></div>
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
