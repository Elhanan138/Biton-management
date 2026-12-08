import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { fmtDateTime, fmtDay, fmtTime, fmtHours, hoursBetween, REQ_LABEL, initials } from '@/lib/util';
import { approveRequestAction, rejectRequestAction, cancelRequestAction, bulkApproveAction } from '@/app/actions/attendance';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import Pager from '@/components/Pager';
import { paginate } from '@/lib/paging';

const chipFor = { pending: 'chip-warning', approved: 'chip-success', rejected: 'chip-danger' };
const NOTES = ['אושר, תודה', 'נא לעדכן אותי מראש בפעם הבאה', 'השעות לא תואמות לסידור — נא לפנות אליי', 'חסר אישור מנהל ישיר'];

export default async function RequestsPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const isAdmin = me.role === 'admin';
  const rows = await q(
    `select r.*, u.full_name, s.clock_in as orig_in, s.clock_out as orig_out, rv.full_name as reviewer
     from correction_requests r join users u on u.id = r.user_id
     left join shifts s on s.id = r.shift_id left join users rv on rv.id = r.reviewed_by
     where ($1 or r.user_id = $2)
     order by (r.status = 'pending') desc, case when r.status = 'pending' then r.created_at end asc, r.created_at desc limit 200`,
    [isAdmin, me.id]
  );
  const pending = rows.filter((r) => r.status === 'pending');
  const done = rows.filter((r) => r.status !== 'pending');
  const waited = (r) => { const h = Math.floor((Date.now() - new Date(r.created_at).getTime()) / 3600e3); return h < 1 ? 'פחות משעה' : h < 24 ? (h === 1 ? 'שעה' : `${h} שעות`) : Math.floor(h / 24) === 1 ? 'יום' : `${Math.floor(h / 24)} ימים`; };
  const pp = paginate(pending, sp.page, 10);
  const hp = paginate(done, sp.hp);
  const old = (r) => Date.now() - new Date(r.created_at).getTime() > 24 * 3600e3;

  const Range = ({ a, b }) => (
    <>
      <b className="rq-t">{fmtTime(a)} – {b ? fmtTime(b) : '?'}</b>
      <span className="sub">{b ? `${fmtHours(hoursBetween(a, b))} שעות` : 'יציאה לא נרשמה'}</span>
    </>
  );

  const Pending = ({ r }) => (
    <article className="card rq">
      <div className="rq-head">
        {isAdmin && <input type="checkbox" name="ids" value={r.id} form="bulk" className="rq-pick" aria-label={`בחירת הבקשה של ${r.full_name}`} />}
        {isAdmin && <span className="avatar" style={{ width: 38, height: 38 }}>{initials(r.full_name)}</span>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <b style={{ fontSize: 16 }}>{isAdmin ? r.full_name : (r.shift_id ? 'תיקון משמרת' : 'דיווח משמרת חסרה')}</b>
          <div className="sub">{fmtDay(r.req_clock_in)}{isAdmin && ` · ${r.shift_id ? 'תיקון משמרת' : 'משמרת חסרה'}`}</div>
        </div>
        <span className={`chip ${old(r) ? 'chip-danger' : 'chip-warning'}`} title={fmtDateTime(r.created_at)}>ממתינה {waited(r)}</span>
      </div>
      <div className="rq-cmp">
        <div className="rq-box">
          <span className="sub">לפני</span>
          {r.shift_id && r.orig_in ? <Range a={r.orig_in} b={r.orig_out} /> : <><b className="rq-t">—</b><span className="sub">לא נרשמה משמרת</span></>}
        </div>
        <Icon name="arrowL" size={20} style={{ color: 'var(--muted-fg)', flexShrink: 0 }} />
        <div className="rq-box after">
          <span className="sub">אחרי האישור</span>
          <Range a={r.req_clock_in} b={r.req_clock_out} />
        </div>
      </div>
      <div className="rq-reason"><Icon name="chat" size={15} />{r.reason}</div>
      {isAdmin ? (
        <form action={approveRequestAction} className="rq-act">
          <input type="hidden" name="id" value={r.id} />
          <input className="input" name="note" list="rq-notes" placeholder="הערה לעובד (לא חובה)" aria-label="הערה לעובד" />
          <Submit formAction={rejectRequestAction} className="btn btn-danger"><Icon name="x" size={16} />דחייה</Submit>
          <Submit className="btn btn-primary"><Icon name="check" size={16} />אישור</Submit>
        </form>
      ) : r.user_id === me.id && (
        <form action={cancelRequestAction}><input type="hidden" name="id" value={r.id} /><Submit className="btn btn-sm" confirm="לבטל את הבקשה?">ביטול הבקשה</Submit></form>
      )}
    </article>
  );

  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div><h1>{isAdmin ? 'בקשות תיקון שעות' : 'הבקשות שלי'}</h1>
          <div className="sub">{isAdmin ? 'אישור משנה את השעות ונרשם ביומן השינויים' : 'בקשות לתיקון או הוספת שעות שנשלחו למנהל'}</div></div>
        {isAdmin && pending.length > 1 && (
          <form id="bulk" action={bulkApproveAction}>
            <Submit className="btn" confirm="לאשר את כל הבקשות שסימנת?"><Icon name="check" size={16} />אישור הבקשות המסומנות</Submit>
          </form>
        )}
      </div>
      <datalist id="rq-notes">{NOTES.map((n) => <option key={n} value={n} />)}</datalist>

      <h2 className="inbox-h">ממתינות לטיפול · {pending.length}</h2>
      {pending.length === 0 ? <div className="card empty" style={{ marginBottom: 16 }}>אין בקשות ממתינות 🎉</div> : (
        <><div className="rq-list">{pp.items.map((r) => <Pending key={r.id} r={r} />)}</div><Pager p={pp} path="/requests" params={sp} unit="בקשות" /></>
      )}

      {done.length > 0 && (
        <>
          <h2 className="inbox-h" style={{ marginTop: 20 }}>היסטוריה</h2>
          <div className="card" style={{ padding: '0 16px' }}>
            {hp.items.map((r) => (
              <div key={r.id} className="inbox-row">
                {isAdmin && <span className="avatar" style={{ width: 36, height: 36 }}>{initials(r.full_name)}</span>}
                <div className="inbox-txt">
                  <b>{isAdmin ? `${r.full_name} · ` : ''}{fmtDay(r.req_clock_in)} · {fmtTime(r.req_clock_in)}–{fmtTime(r.req_clock_out)}</b>
                  <div className="sub">{r.reason}{r.review_note ? ` · הערת מנהל: ${r.review_note}` : ''}</div>
                  {r.reviewer && <div className="sub inbox-time">טופל ע״י {r.reviewer} · {fmtDateTime(r.reviewed_at)}</div>}
                </div>
                <span className={`chip ${chipFor[r.status]}`}>{REQ_LABEL[r.status]}</span>
              </div>
            ))}
          </div>
          <Pager p={hp} path="/requests" params={sp} name="hp" unit="בקשות" />
        </>
      )}
    </>
  );
}
