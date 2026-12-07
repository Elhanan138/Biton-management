import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { q } from '@/lib/db';
import { fmtTime, initials, WEEKDAYS, tzParts } from '@/lib/util';
import LiveTimer from '@/components/LiveTimer';
import AutoRefresh from '@/components/AutoRefresh';

export default async function LivePage() {
  await requireAdmin();
  const rows = await q(
    `select u.id, u.full_name, u.job_title, u.country, u.work_days, u.shift_start, s.clock_in
     from users u left join shifts s on s.user_id = u.id and s.clock_out is null
     where u.active order by (s.clock_in is null), s.clock_in, u.full_name`
  );
  const dow = new Date(`${tzParts().y}-${tzParts().m}-${tzParts().d}T12:00:00Z`).getUTCDay();
  const working = rows.filter((r) => r.clock_in);
  const off = rows.filter((r) => !r.clock_in);
  return (
    <>
      <AutoRefresh seconds={60} />
      <div className="page-head"><div><h1>מי במשמרת עכשיו</h1><div className="sub">מתעדכן אוטומטית כל דקה · היום יום {WEEKDAYS[dow]}</div></div></div>
      <div className="grid g3" style={{ marginBottom: 14 }}>
        <div className="kpi"><div className="l">במשמרת</div><div className="v" style={{ color: 'var(--primary)' }}>{working.length}</div></div>
        <div className="kpi"><div className="l">לא במשמרת</div><div className="v">{off.length}</div></div>
        <div className="kpi"><div className="l">אמורים לעבוד היום</div><div className="v">{rows.filter((r) => (r.work_days || []).includes(dow)).length}</div></div>
      </div>
      <div className="card">
        <div className="card-title"><h2>במשמרת</h2></div>
        {working.length === 0 ? <div className="empty">אף אחד לא במשמרת כרגע</div> : working.map((r) => (
          <Link key={r.id} href={`/attendance?user=${r.id}`} className="list-row">
            <span className="row" style={{ gap: 10 }}><span className="avatar">{initials(r.full_name)}</span>
              <span><span style={{ fontWeight: 500 }}>{r.full_name}</span><div className="sub" style={{ fontSize: 12.5 }}>{[r.job_title, r.country].filter(Boolean).join(' · ')}</div></span></span>
            <span style={{ textAlign: 'end' }}><LiveTimer since={r.clock_in} seconds={false} className="head" /><div className="sub" style={{ fontSize: 12 }}>מ-{fmtTime(r.clock_in)}</div></span>
          </Link>
        ))}
      </div>
      <div className="card">
        <div className="card-title"><h2>לא במשמרת</h2></div>
        {off.map((r) => {
          const expected = (r.work_days || []).includes(dow);
          return (
            <Link key={r.id} href={`/attendance?user=${r.id}`} className="list-row">
              <span className="row" style={{ gap: 10 }}><span className="avatar" style={{ background: 'var(--muted)', color: 'var(--muted-fg)' }}>{initials(r.full_name)}</span>{r.full_name}</span>
              {expected ? <span className="chip chip-warning">יום עבודה{r.shift_start ? ` · ${String(r.shift_start).slice(0, 5)}` : ''}</span> : <span className="chip">לא יום עבודה</span>}
            </Link>
          );
        })}
      </div>
    </>
  );
}
