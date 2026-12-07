import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { fmtDateTime, fmtHours, hoursBetween, REQ_LABEL, initials } from '@/lib/util';
import { approveRequestAction, rejectRequestAction, cancelRequestAction } from '@/app/actions/attendance';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';

const chipFor = { pending: 'chip-warning', approved: 'chip-success', rejected: 'chip-danger' };

export default async function RequestsPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const isAdmin = me.role === 'admin';
  const rows = await q(
    `select r.*, u.full_name, s.clock_in as orig_in, s.clock_out as orig_out, rv.full_name as reviewer
     from correction_requests r join users u on u.id = r.user_id
     left join shifts s on s.id = r.shift_id left join users rv on rv.id = r.reviewed_by
     where ($1 or r.user_id = $2)
     order by (r.status = 'pending') desc, r.created_at desc limit 200`,
    [isAdmin, me.id]
  );
  const pending = rows.filter((r) => r.status === 'pending');
  const done = rows.filter((r) => r.status !== 'pending');

  const Item = ({ r }) => (
    <div className="list-row" style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 8 }}>
      <div className="spread" style={{ width: '100%' }}>
        <span className="row" style={{ gap: 8 }}>
          {isAdmin && <><span className="avatar">{initials(r.full_name)}</span><b style={{ fontWeight: 500 }}>{r.full_name}</b></>}
          <span className="chip">{r.shift_id ? 'תיקון משמרת' : 'משמרת חסרה'}</span>
        </span>
        <span className={`chip ${chipFor[r.status]}`}>{REQ_LABEL[r.status]}</span>
      </div>
      <div style={{ fontSize: 14 }}>
        {r.shift_id && r.orig_in && <div className="sub">מקור: {fmtDateTime(r.orig_in)} – {r.orig_out ? fmtDateTime(r.orig_out) : 'פתוחה'}</div>}
        <div>מבוקש: <b style={{ fontWeight: 500 }}>{fmtDateTime(r.req_clock_in)} – {fmtDateTime(r.req_clock_out)}</b> ({fmtHours(hoursBetween(r.req_clock_in, r.req_clock_out))})</div>
        <div className="sub">סיבה: {r.reason}</div>
        {r.review_note && <div className="sub">הערת מנהל: {r.review_note}</div>}
        {r.reviewer && <div className="sub" style={{ fontSize: 12 }}>טופל ע״י {r.reviewer} · {fmtDateTime(r.reviewed_at)}</div>}
      </div>
      {r.status === 'pending' && isAdmin && (
        <form action={approveRequestAction} className="row" style={{ width: '100%' }}>
          <input type="hidden" name="id" value={r.id} />
          <input className="input" name="note" placeholder="הערה לעובד (לא חובה)" style={{ flex: 1, minWidth: 160 }} />
          <Submit>אישור</Submit>
          <Submit formAction={rejectRequestAction} className="btn btn-danger">דחייה</Submit>
        </form>
      )}
      {r.status === 'pending' && !isAdmin && r.user_id === me.id && (
        <form action={cancelRequestAction}><input type="hidden" name="id" value={r.id} /><Submit className="btn btn-sm" confirm="לבטל את הבקשה?">ביטול בקשה</Submit></form>
      )}
    </div>
  );

  return (
    <>
      <Flash sp={sp} />
      <div className="page-head"><div><h1>{isAdmin ? 'בקשות תיקון שעות' : 'הבקשות שלי'}</h1>
        <div className="sub">{isAdmin ? 'אישור משנה את השעות ונרשם ביומן השינויים' : 'בקשות לתיקון או הוספת שעות שנשלחו למנהל'}</div></div></div>
      <div className="card">
        <div className="card-title"><h2>ממתינות <span className="chip chip-warning">{pending.length}</span></h2></div>
        {pending.length === 0 ? <div className="empty">אין בקשות ממתינות</div> : pending.map((r) => <Item key={r.id} r={r} />)}
      </div>
      {done.length > 0 && (
        <div className="card">
          <div className="card-title"><h2>היסטוריה</h2></div>
          {done.map((r) => <Item key={r.id} r={r} />)}
        </div>
      )}
    </>
  );
}
