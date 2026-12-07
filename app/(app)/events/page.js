import { requireUser } from '@/lib/auth';
import { DateField } from '@/components/DateTime';
import { q } from '@/lib/db';
import { upcoming, whenLabel } from '@/lib/people';
import { fmtPlainDate, todayIso } from '@/lib/util';
import { createEventAction, deleteEventAction } from '@/app/actions/org';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import NotifyPreview from '@/components/NotifyPreview';

export default async function EventsPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const isAdmin = me.role === 'admin';
  const items = await upcoming(90);
  const past = isAdmin ? await q(`select id, title, event_date from events where event_date < $1::date order by event_date desc limit 10`, [todayIso()]) : [];
  return (
    <>
      <Flash sp={sp} />
      <div className="page-head"><div><h1>ימי הולדת ואירועים</h1><div className="sub">90 הימים הקרובים</div></div></div>
      {isAdmin && (
        <details className="card inline" style={{ marginBottom: 14 }}>
          <summary className="spread"><h3>אירוע חדש</h3><Icon name="plus" /></summary>
          <form action={createEventAction} className="form-grid" style={{ marginTop: 12 }}>
            <div className="field"><label>כותרת</label><input className="input" name="title" required placeholder="ערב צוות" /></div>
            <div className="field"><label>תאריך</label><DateField name="event_date" required /></div>
            <div className="field full"><label>פרטים</label><textarea className="input" name="description" /></div>
            <div className="full row" style={{ gap: 4 }}><label className="check"><input type="checkbox" name="notify" defaultChecked />לשלוח התראה לכל העובדים</label><NotifyPreview title="אירוע חדש: {title}" body={"{event_date}\n{description}"} link="/events" recipients="כל העובדים" /></div>
            <div className="full"><Submit>הוספה</Submit></div>
          </form>
          <p className="sub" style={{ marginBottom: 0 }}>ימי הולדת נלקחים אוטומטית מכרטיס העובד.</p>
        </details>
      )}
      <div className="card">
        {items.length === 0 && <div className="empty">אין אירועים קרובים</div>}
        {items.map((e, i) => (
          <div key={i} className="list-row" style={{ alignItems: 'flex-start' }}>
            <span className="row" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              <span className="avatar" style={{ borderRadius: 8 }}><Icon name={e.kind === 'birthday' ? 'cake' : 'calendar'} size={16} /></span>
              <span><span style={{ fontWeight: 500 }}>{e.kind === 'birthday' ? `יום הולדת ל${e.title}` : e.title}</span>
                <div className="sub" style={{ fontSize: 12.5 }}>{fmtPlainDate(e.date)}</div>
                {e.description && <div style={{ fontSize: 14, whiteSpace: 'pre-wrap' }}>{e.description}</div>}</span>
            </span>
            <span className="row" style={{ gap: 4 }}>
              <span className={`chip ${e.diff === 0 ? 'chip-primary' : ''}`}>{whenLabel(e.diff)}</span>
              {isAdmin && e.kind === 'event' && <form action={deleteEventAction}><input type="hidden" name="id" value={e.id} /><Submit className="icon-btn" confirm="למחוק את האירוע?" title="מחיקה"><Icon name="trash" size={15} /></Submit></form>}
            </span>
          </div>
        ))}
      </div>
      {past.length > 0 && (
        <div className="card">
          <div className="card-title"><h3>אירועים שעברו</h3></div>
          {past.map((e) => (
            <div key={e.id} className="list-row"><span>{e.title} <span className="sub">· {fmtPlainDate(e.event_date)}</span></span>
              <form action={deleteEventAction}><input type="hidden" name="id" value={e.id} /><Submit className="icon-btn" confirm="למחוק?" title="מחיקה"><Icon name="trash" size={15} /></Submit></form></div>
          ))}
        </div>
      )}
    </>
  );
}
