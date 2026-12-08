import Pager from '@/components/Pager';
import { paginate } from '@/lib/paging';
import Link from 'next/link';
import { getSettings } from '@/lib/server';
import { teamMonth, isMonthLocked } from '@/lib/attendance';
import { toggleMonthLockAction } from '@/app/actions/attendance';
import Submit from '@/components/Submit';
import { validMonth, fmtHours, fmtMoney, initials } from '@/lib/util';
import MonthNav from '@/components/MonthNav';
import Icon from '@/components/Icon';

export default async function Payroll({ sp, tabs }) {
  const s = await getSettings();
  const month = validMonth(sp.month);
  const [rows, locked] = await Promise.all([teamMonth(month, s), isMonthLocked(month)]);
  const tot = rows.reduce((a, r) => ({
    hours: a.hours + r.total.hours, ot: a.ot + r.total.ot1 + r.total.ot2, pay: a.pay + r.total.pay, open: a.open + r.openCount,
  }), { hours: 0, ot: 0, pay: 0, open: 0 });
  return (
    <>
      <div className="page-head">
        <div><h1>דוחות שעות ושכר</h1><div className="sub">שעות נוספות: {Math.round(Number(s.ot1_rate) * 100)}% ל-{Number(s.ot1_hours)} השעות הראשונות מעל התקן, {Math.round(Number(s.ot2_rate) * 100)}% מעבר לכך</div></div>
        <div className="row">
          <MonthNav month={month} base="/admin/reports" extra="&src=payroll" />
          <form action={toggleMonthLockAction}><input type="hidden" name="month" value={month} />
            <Submit className={`btn ${locked ? 'btn-warning' : ''}`} confirm={locked ? 'לפתוח את החודש לעריכה?' : 'לנעול את החודש? לא ניתן יהיה לערוך שעות, לאשר תיקונים או להחתים בו.'}><Icon name="lock" size={15} />{locked ? 'חודש נעול · פתיחה' : 'נעילת חודש'}</Submit></form>
          <a className="btn" href={`/print/reports?month=${month}`} target="_blank"><Icon name="file" size={16} />PDF לרו״ח</a>
          <a className="btn btn-primary" href={`/api/reports/excel?month=${month}&user=all`}><Icon name="download" size={16} />ייצוא Excel</a>
        </div>
      </div>
      {tabs}
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="kpi"><div className="l">סה״כ שעות</div><div className="v">{fmtHours(tot.hours)}</div></div>
        <div className="kpi"><div className="l">שעות נוספות</div><div className="v">{fmtHours(tot.ot)}</div></div>
        <div className="kpi"><div className="l">עלות שכר מחושבת</div><div className="v">{fmtMoney(tot.pay)}</div></div>
        <div className="kpi"><div className="l">משמרות פתוחות</div><div className="v">{tot.open}</div></div>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>עובד</th><th>ימים</th><th>שעות</th><th>רגילות</th><th>{Math.round(Number(s.ot1_rate) * 100)}%</th><th>{Math.round(Number(s.ot2_rate) * 100)}%</th><th>תעריף</th><th>שכר</th><th></th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={9} className="empty">אין עובדים</td></tr>}
              {paginate(rows, sp.page).items.map((r) => (
                <tr key={r.user.id}>
                  <td><Link href={`/attendance?month=${month}&user=${r.user.id}`} className="row" style={{ gap: 8 }}><span className="avatar">{initials(r.user.full_name)}</span>
                    <span>{r.user.full_name}{!r.user.active && <span className="chip" style={{ marginInlineStart: 6 }}>לא פעיל</span>}{r.openCount > 0 && <span className="chip chip-primary" style={{ marginInlineStart: 6 }}>פתוחה</span>}</span></Link></td>
                  <td>{r.total.days}</td>
                  <td>{fmtHours(r.total.hours)}</td>
                  <td>{fmtHours(r.total.regular)}</td>
                  <td>{fmtHours(r.total.ot1)}</td>
                  <td>{fmtHours(r.total.ot2)}</td>
                  <td>{fmtMoney(r.rate)}</td>
                  <td style={{ fontWeight: 500 }}>{fmtMoney(r.total.pay)}</td>
                  <td><a className="icon-btn" href={`/api/reports/excel?month=${month}&user=${r.user.id}`} aria-label="Excel"><Icon name="download" size={16} /></a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager p={paginate(rows, sp.page)} path="/admin/reports" params={sp} unit="עובדים" />
      </div>
      <p className="sub">משמרות פתוחות לא נספרות עד לסגירתן. לחיצה על עובד פותחת את פירוט המשמרות לעריכה.</p>
    </>
  );
}
