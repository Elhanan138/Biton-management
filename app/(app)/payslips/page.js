import { requireUser } from '@/lib/auth';
import FileInput from '@/components/FileInput';
import { MonthField } from '@/components/DateTime';
import { q } from '@/lib/db';
import { fmtDate, fileSize, monthLabel, currentMonth, shiftMonth, initials } from '@/lib/util';
import { uploadPayslipAction, deletePayslipAction } from '@/app/actions/org';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import FileView from '@/components/FileView';
import NotifyPreview from '@/components/NotifyPreview';

export default async function PayslipsPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const isAdmin = me.role === 'admin';
  const rows = await q(
    `select p.id, p.user_id, p.period, p.name, p.mime, p.size, p.created_at, u.full_name
     from payslips p join users u on u.id = p.user_id
     where ($1 or p.user_id = $2) order by p.period desc, u.full_name`,
    [isAdmin, me.id]
  );
  const users = isAdmin ? await q(`select id, full_name from users where active order by full_name`) : [];
  const prev = shiftMonth(currentMonth(), -1);
  const periods = [...new Set(rows.map((r) => r.period))];
  return (
    <>
      <Flash sp={sp} />
      <div className="page-head"><div><h1>תלושי שכר</h1><div className="sub">{isAdmin ? 'כל עובד רואה רק את התלושים שלו' : 'התלושים האישיים שלך'}</div></div></div>
      {isAdmin && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="card-title"><h3>העלאת תלוש</h3></div>
          <form action={uploadPayslipAction} className="form-grid">
            <div className="field"><label>עובד</label>
              <select className="input" name="user_id" required defaultValue=""><option value="" disabled>בחירה…</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></div>
            <div className="field"><label>חודש</label><MonthField name="period" required defaultValue={prev} /></div>
            <div className="field full"><label>קובץ PDF (עד 4MB)</label><FileInput accept="application/pdf,image/*" required /></div>
            <div className="full sub row" style={{ fontSize: 12.5, gap: 4 }}><NotifyPreview title="תלוש שכר {period} זמין" body="אפשר לצפות ולהוריד בפורטל" link="/payslips" recipients="{user_id}" />העובד יקבל התראה ומייל. העלאה חוזרת לאותו חודש מחליפה את הקובץ.</div>
            <div className="full"><Submit><Icon name="upload" size={16} />העלאה</Submit></div>
          </form>
        </div>
      )}
      {rows.length === 0 && <div className="card empty">עוד אין תלושים</div>}
      {periods.map((p) => (
        <div className="card" key={p}>
          <div className="card-title"><h2>{monthLabel(p)}</h2></div>
          {rows.filter((r) => r.period === p).map((r) => (
            <div key={r.id} className="list-row">
              <FileView src={`/api/files/payslip/${r.id}`} name={r.name || `תלוש ${monthLabel(p)}`} mime={r.mime} className="row" style={{ gap: 10 }}>
                {isAdmin ? <span className="avatar">{initials(r.full_name)}</span> : <span className="avatar" style={{ borderRadius: 8 }}><Icon name="wallet" size={16} /></span>}
                <span><span style={{ fontWeight: 500 }}>{isAdmin ? r.full_name : `תלוש ${monthLabel(p)}`}</span><div className="sub" style={{ fontSize: 12.5 }}>{fileSize(r.size)} · הועלה {fmtDate(r.created_at)}</div></span>
              </FileView>
              <span className="row" style={{ gap: 2 }}>
                <a className="icon-btn" href={`/api/files/payslip/${r.id}`} aria-label="הורדה"><Icon name="download" size={16} /></a>
                {isAdmin && <form action={deletePayslipAction}><input type="hidden" name="id" value={r.id} /><Submit className="icon-btn" confirm="למחוק את התלוש?" title="מחיקה"><Icon name="trash" size={16} /></Submit></form>}
              </span>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
