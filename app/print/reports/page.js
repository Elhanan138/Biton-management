import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/server';
import { teamMonth, isMonthLocked } from '@/lib/attendance';
import { validMonth, monthLabel, fmtHours, fmtMoney, fmtTime, fmtPlainDate } from '@/lib/util';
import AutoPrint from '@/components/AutoPrint';

// דוח שעות חודשי להדפסה / PDF — לרואה החשבון
export default async function PrintReports({ searchParams }) {
  const sp = await searchParams;
  await requireAdmin();
  const s = await getSettings();
  const month = validMonth(sp.month);
  const [rows, locked] = await Promise.all([teamMonth(month, s), isMonthLocked(month)]);
  const p1 = Math.round(Number(s.ot1_rate) * 100), p2 = Math.round(Number(s.ot2_rate) * 100);
  const tot = rows.reduce((a, r) => ({ h: a.h + r.total.hours, pay: a.pay + r.total.pay }), { h: 0, pay: 0 });
  return (
    <main className="print-doc">
      <div className="spread"><div><h1>{s.org_name} · דוח שעות {monthLabel(month)}</h1>
        <div className="sub">הופק {fmtPlainDate(new Date())} · {locked ? '🔒 חודש נעול (סופי)' : 'טיוטה — החודש טרם ננעל'}</div></div><AutoPrint /></div>
      <h2>סיכום</h2>
      <table className="table">
        <thead><tr><th>עובד</th><th>ימים</th><th>שעות</th><th>רגילות</th><th>{p1}%</th><th>{p2}%</th><th>תעריף</th><th>שכר</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.user.id}><td>{r.user.full_name}</td><td>{r.total.days}</td><td>{fmtHours(r.total.hours)}</td><td>{fmtHours(r.total.regular)}</td><td>{fmtHours(r.total.ot1)}</td><td>{fmtHours(r.total.ot2)}</td><td>{fmtMoney(r.rate)}</td><td>{fmtMoney(r.total.pay)}</td></tr>)}</tbody>
        <tfoot><tr><th>סה״כ</th><th></th><th>{fmtHours(tot.h)}</th><th colSpan={4}></th><th>{fmtMoney(tot.pay)}</th></tr></tfoot>
      </table>
      {rows.filter((r) => r.days.length).map((r) => (
        <section key={r.user.id} className="print-page">
          <h2>{r.user.full_name}{r.user.job_title ? ` · ${r.user.job_title}` : ''}</h2>
          <table className="table">
            <thead><tr><th>יום</th><th>משמרות</th><th>שעות</th><th>רגילות</th><th>{p1}%</th><th>{p2}%</th></tr></thead>
            <tbody>{r.days.map((d) => <tr key={d.day}><td>{fmtPlainDate(d.day)}</td><td>{d.shifts.map((x) => `${fmtTime(x.clock_in)}–${fmtTime(x.clock_out)}`).join(', ')}</td><td>{fmtHours(d.hours)}</td><td>{fmtHours(d.regular)}</td><td>{fmtHours(d.ot1)}</td><td>{fmtHours(d.ot2)}</td></tr>)}</tbody>
            <tfoot><tr><th>סה״כ</th><th>{r.total.days} ימים</th><th>{fmtHours(r.total.hours)}</th><th>{fmtHours(r.total.regular)}</th><th>{fmtHours(r.total.ot1)}</th><th>{fmtHours(r.total.ot2)}</th></tr></tfoot>
          </table>
          {r.openCount > 0 && <p className="sub">* {r.openCount} משמרות פתוחות לא נספרו</p>}
          <div className="sign">חתימת עובד: ____________ &nbsp;&nbsp; חתימת מנהל: ____________</div>
        </section>
      ))}
    </main>
  );
}
