import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import FileInput from '@/components/FileInput';
import { MonthField } from '@/components/DateTime';
import { q, one } from '@/lib/db';
import { fmtDate, fmtMoney, fileSize, monthLabel, currentMonth, shiftMonth, initials } from '@/lib/util';
import { uploadPayslipAction, deletePayslipAction } from '@/app/actions/org';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import FileView from '@/components/FileView';
import NotifyPreview from '@/components/NotifyPreview';
import Pager from '@/components/Pager';
import { paginate } from '@/lib/paging';

const SHORT = ['ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳'];

export default async function PayslipsPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const isAdmin = me.role === 'admin';
  const users = isAdmin ? await q(`select id, full_name from users where active order by full_name`) : [];
  // מנהל יכול לבחור עובד ולראות את התצוגה האישית שלו
  const who = isAdmin && Number(sp.user) ? await one(`select id, full_name from users where id = $1`, [Number(sp.user)]) : null;
  const personal = !isAdmin || !!who;
  const uid = who ? who.id : me.id;
  const rows = await q(
    `select p.id, p.user_id, p.period, p.name, p.mime, p.size, p.net, p.created_at, u.full_name
     from payslips p join users u on u.id = p.user_id
     where (${personal ? 'p.user_id = $1' : 'true'}) order by p.period desc, u.full_name`,
    personal ? [uid] : []
  );
  const years = [...new Set(rows.map((r) => r.period.slice(0, 4)))];
  const year = years.includes(sp.year) ? sp.year : years[0] || currentMonth().slice(0, 4);
  const inYear = rows.filter((r) => r.period.startsWith(year));
  const pg = paginate(inYear, sp.page);
  const periods = [...new Set(pg.items.map((r) => r.period))];
  const prev = shiftMonth(currentMonth(), -1);
  const base = (o = {}) => {
    const p = new URLSearchParams();
    const v = { user: who?.id || '', year, ...o };
    for (const [k, x] of Object.entries(v)) if (x) p.set(k, x);
    const s = p.toString();
    return s ? `/payslips?${s}` : '/payslips';
  };
  const latest = personal ? rows[0] : null;
  const prevOf = (r) => rows.find((x) => x.user_id === r.user_id && x.period === shiftMonth(r.period, -1));
  const nets = Array.from({ length: 12 }, (_, i) => {
    const r = personal && inYear.find((x) => x.period === `${year}-${String(i + 1).padStart(2, '0')}`);
    return { m: i, v: r?.net != null ? Number(r.net) : null };
  });
  const netVals = nets.filter((n) => n.v != null);
  const maxNet = Math.max(1, ...netVals.map((n) => n.v));
  const avgNet = netVals.length ? netVals.reduce((a, n) => a + n.v, 0) / netVals.length : 0;

  const Row = ({ r }) => (
    <div className="list-row">
      <FileView src={`/api/files/payslip/${r.id}`} name={r.name || `תלוש ${monthLabel(r.period)}`} mime={r.mime} className="row" style={{ gap: 10, flexWrap: 'nowrap', textAlign: 'start' }}>
        {personal ? <span className="file-ic"><Icon name="wallet" size={18} /></span> : <span className="avatar" style={{ width: 38, height: 38 }}>{initials(r.full_name)}</span>}
        <span><b style={{ fontWeight: 600 }}>{personal ? `תלוש ${monthLabel(r.period)}` : r.full_name}</b>
          <div className="sub">{r.net != null ? `נטו ${fmtMoney(r.net)} · ` : ''}{fileSize(r.size)} · הועלה {fmtDate(r.created_at)}</div></span>
      </FileView>
      <span className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
        <a className="icon-btn" href={`/api/files/payslip/${r.id}`} download aria-label="הורדה" title="הורדה"><Icon name="download" size={17} /></a>
        {isAdmin && <form action={deletePayslipAction}><input type="hidden" name="id" value={r.id} /><Submit className="icon-btn" confirm="למחוק את התלוש?" title="מחיקה"><Icon name="trash" size={17} /></Submit></form>}
      </span>
    </div>
  );

  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div><h1>{who ? `תלושי שכר · ${who.full_name}` : 'תלושי שכר'}</h1><div className="sub">{isAdmin && !who ? 'כל עובד רואה רק את התלושים שלו' : 'התלושים האישיים'}</div></div>
        {isAdmin && (
          <form className="row" style={{ gap: 6 }}>
            <select className="input" name="user" defaultValue={who?.id || ''} style={{ width: 190 }} aria-label="עובד">
              <option value="">כל העובדים</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
            </select>
            <button className="btn">הצגה</button>
          </form>
        )}
      </div>

      {isAdmin && (
        <details className="card inline" style={{ marginBottom: 14 }}>
          <summary className="spread"><h3 className="row" style={{ gap: 8 }}><Icon name="upload" size={18} />העלאת תלוש</h3><Icon name="plus" /></summary>
          <form action={uploadPayslipAction} className="form-grid" style={{ marginTop: 12 }}>
            <div className="field"><label>עובד</label>
              <select className="input" name="user_id" required defaultValue={who?.id || ''}><option value="" disabled>בחירה…</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></div>
            <div className="field"><label>חודש</label><MonthField name="period" required defaultValue={prev} /></div>
            <div className="field"><label>סכום נטו (לא חובה — מציג גרף לעובד)</label><input className="input" name="net" inputMode="decimal" placeholder="8,450" /></div>
            <div className="field"><label>קובץ PDF (עד 4MB)</label><FileInput accept="application/pdf,image/*" required /></div>
            <div className="full sub row" style={{ gap: 4 }}><NotifyPreview title="תלוש שכר {period} זמין" body="אפשר לצפות ולהוריד בפורטל" link="/payslips" recipients="{user_id}" />העובד יקבל התראה. העלאה חוזרת לאותו חודש מחליפה את הקובץ.</div>
            <div className="full"><Submit><Icon name="upload" size={16} />העלאה</Submit></div>
          </form>
        </details>
      )}

      {rows.length === 0 ? <div className="card empty">עוד אין תלושים</div> : (
        <>
          {latest && (
            <section className="card pay-hero">
              <div className="file-ic" style={{ width: 52, height: 52 }}><Icon name="wallet" size={24} /></div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="sub">התלוש האחרון</div>
                <h2 style={{ margin: '2px 0' }}>{monthLabel(latest.period)}</h2>
                {latest.net != null && (
                  <div className="row" style={{ gap: 8 }}>
                    <span className="pay-net">{fmtMoney(latest.net)}</span><span className="sub">נטו</span>
                    {prevOf(latest)?.net != null && (() => { const d = Number(latest.net) - Number(prevOf(latest).net); return d ? <span className={`chip ${d > 0 ? 'chip-success' : ''}`}>{d > 0 ? '▲' : '▼'} {fmtMoney(Math.abs(d))} מהחודש הקודם</span> : null; })()}
                  </div>
                )}
              </div>
              <div className="row" style={{ gap: 8 }}>
                <a className="btn" href={`/api/files/payslip/${latest.id}`} download><Icon name="download" size={16} />הורדה</a>
                <FileView src={`/api/files/payslip/${latest.id}`} name={latest.name} mime={latest.mime} className="btn btn-primary">צפייה בתלוש</FileView>
              </div>
            </section>
          )}

          <div className="doc-bar" style={{ marginTop: 14 }}>
            <nav className="doc-cats" aria-label="שנה">{years.map((y) => <Link key={y} href={base({ year: y })} className={`qchip ${y === year ? 'on' : ''}`}>{y}</Link>)}</nav>
            {personal && inYear.length > 0 && <a className="btn" href={`/api/payslips/zip?year=${year}${who ? `&user=${who.id}` : ''}`}><Icon name="download" size={16} />הורדת כל {year} (ZIP)</a>}
          </div>

          {personal && netVals.length >= 2 && (
            <section className="card" style={{ marginBottom: 14 }}>
              <div className="card-title"><h2>נטו לאורך {year}</h2><span className="sub">ממוצע {fmtMoney(avgNet)}</span></div>
              <div className="net-chart" role="img" aria-label={`שכר נטו לפי חודש ב-${year}`}>
                {nets.map((n) => (
                  <div key={n.m} className="net-col" title={n.v != null ? `${SHORT[n.m]}: ${fmtMoney(n.v)}` : `${SHORT[n.m]}: אין נתון`}>
                    <span className="net-track"><span className="net-v">{n.v != null ? Math.round(n.v).toLocaleString('he-IL') : ''}</span><span className="net-bar" style={{ height: n.v != null ? `${Math.max(3, (n.v / maxNet) * 100)}%` : 0 }} /></span>
                    <span className="net-m">{SHORT[n.m]}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {personal ? (
            <div className="card">{pg.items.map((r) => <Row key={r.id} r={r} />)}<Pager p={pg} path="/payslips" params={sp} unit="תלושים" /></div>
          ) : periods.map((p) => (
            <div className="card" key={p}>
              <div className="card-title"><h2>{monthLabel(p)}</h2><span className="sub">{inYear.filter((r) => r.period === p).length} תלושים</span></div>
              {pg.items.filter((r) => r.period === p).map((r) => <Row key={r.id} r={r} />)}
            </div>
          ))}
          <Pager p={pg} path="/payslips" params={sp} unit="תלושים" />
        </>
      )}
    </>
  );
}
