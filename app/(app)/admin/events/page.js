import Pager from '@/components/Pager';
import { paginate } from '@/lib/paging';
import SettingsTabs from '@/components/SettingsTabs';
import { requireAdmin } from '@/lib/auth';
import { q } from '@/lib/db';
import { upcoming, whenLabel } from '@/lib/people';
import { fmtPlainDate, todayIso } from '@/lib/util';
import { createEventAction, deleteEventAction, togglePinAction } from '@/app/actions/org';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import NotifyPreview from '@/components/NotifyPreview';
import { DateField } from '@/components/DateTime';

// ניהול עדכונים ואירועים (מוצגים לעובדים בדף הפורטל)
export default async function AdminEventsPage({ searchParams }) {
  const sp = await searchParams;
  await requireAdmin();
  const [items, updates, past] = await Promise.all([
    upcoming(90),
    q(`select id, title, event_date, description, pinned from events where kind = 'update' order by pinned desc, event_date desc, id desc limit 300`),
    q(`select id, title, event_date from events where kind = 'event' and event_date < $1::date order by event_date desc limit 10`, [todayIso()]),
  ]);
  const upg = paginate(updates, sp.page, 10);
  const Del = ({ id }) => <form action={deleteEventAction}><input type="hidden" name="id" value={id} /><Submit className="icon-btn" confirm="למחוק?" title="מחיקה"><Icon name="trash" size={15} /></Submit></form>;
  return (
    <>
      <Flash sp={sp} />
      <SettingsTabs active="/admin/events" />
      <form action={createEventAction} className="card" style={{ marginBottom: 14 }}>
        <div className="card-title"><h3>פרסום חדש</h3><span className="sub" style={{ fontSize: 13 }}>מופיע לכל העובדים בדף הפורטל</span></div>
        <div className="form-grid">
          <div className="field"><label>סוג</label>
            <select className="input" name="kind" defaultValue="update"><option value="update">עדכון / הודעה לארגון</option><option value="event">אירוע (בתאריך)</option></select></div>
          <div className="field"><label>תאריך <span className="sub">(בעדכון — ברירת מחדל היום)</span></label><DateField name="event_date" /></div>
          <div className="field full"><label>כותרת</label><input className="input" name="title" required placeholder="חג שמח! / ערב צוות" /></div>
          <div className="field full"><label>תוכן</label><textarea className="input" name="description" rows={3} /></div>
          <div className="full row" style={{ gap: 14 }}>
            <label className="check"><input type="checkbox" name="pinned" />הצמדה לראש הפורטל</label>
            <span className="row" style={{ gap: 4 }}><label className="check"><input type="checkbox" name="notify" defaultChecked />התראה לכל העובדים</label>
              <NotifyPreview title="{title}" body={"{event_date}\n{description}"} link="/" recipients="כל העובדים" /></span>
          </div>
          <div className="full"><Submit>פרסום</Submit></div>
        </div>
      </form>

      <div className="grid g2 collapse" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-title"><h3>עדכונים</h3><span className="chip">{updates.length}</span></div>
          {updates.length === 0 && <div className="empty">עוד לא פורסמו עדכונים</div>}
          {upg.items.map((u) => (
            <div key={u.id} className="list-row" style={{ alignItems: 'flex-start' }}>
              <span style={{ minWidth: 0 }}><span style={{ fontWeight: 500 }}>{u.pinned && '📌 '}{u.title}</span>
                <div className="sub" style={{ fontSize: 12.5 }}>{fmtPlainDate(u.event_date)}</div>
                {u.description && <div style={{ fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{u.description}</div>}</span>
              <span className="row" style={{ gap: 2, flexShrink: 0 }}>
                <form action={togglePinAction}><input type="hidden" name="id" value={u.id} /><Submit className="btn btn-sm">{u.pinned ? 'ביטול הצמדה' : 'הצמדה'}</Submit></form>
                <Del id={u.id} />
              </span>
            </div>
          ))}
          <Pager p={upg} path="/admin/events" params={sp} unit="עדכונים" />
        </div>
        <div className="card">
          <div className="card-title"><h3>אירועים וימי הולדת קרובים</h3></div>
          {items.length === 0 && <div className="empty">אין אירועים קרובים</div>}
          {items.map((e, i) => (
            <div key={i} className="list-row">
              <span className="row" style={{ gap: 8 }}><Icon name={e.kind === 'birthday' ? 'cake' : 'calendar'} size={15} />{e.kind === 'birthday' ? `יום הולדת ל${e.title}` : e.title}<span className="sub">· {fmtPlainDate(e.date)}</span></span>
              <span className="row" style={{ gap: 4 }}><span className={`chip ${e.diff === 0 ? 'chip-primary' : ''}`}>{whenLabel(e.diff)}</span>{e.kind === 'event' && <Del id={e.id} />}</span>
            </div>
          ))}
          <p className="sub" style={{ fontSize: 12.5 }}>ימי הולדת נלקחים אוטומטית מכרטיס העובד.</p>
          {past.length > 0 && <><h4 style={{ margin: '10px 0 4px' }}>אירועים שעברו</h4>
            {past.map((e) => <div key={e.id} className="list-row"><span>{e.title} <span className="sub">· {fmtPlainDate(e.event_date)}</span></span><Del id={e.id} /></div>)}</>}
        </div>
      </div>
    </>
  );
}
