import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { getSettings } from '@/lib/server';
import { getOpenShift, monthShifts, summarize } from '@/lib/attendance';
import { resolveLayout } from '@/lib/portal';
import { currentMonth, todayIso, fmtLong, fmtHours, fmtTime, fmtDue, fmtPlainDate, fmtRelative, hoursBetween, isoDate, STATUS_LABEL, STATUS_CHIP, PRIORITY_LABEL, PRIORITY_CHIP } from '@/lib/util';
import { setStatusAction, createTaskAction } from '@/app/actions/tasks';
import { toggleOnboardingAction } from '@/app/actions/org';
import { savePortalLayoutAction } from '@/app/actions/portal';
import TaskPanel from '@/components/TaskPanel';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import FileView from '@/components/FileView';
import LiveTimer from '@/components/LiveTimer';
import { clockInAction, clockOutAction } from '@/app/actions/attendance';
import { SPANS } from '@/lib/portal';

function weekStart(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10) + ' 00:00:00';
}

// דף הפורטל — ווידג'טים בהתאמה אישית (בהשראת "דף הבית" של Blossom PM)
export default async function Portal({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const s = await getSettings();
  const isAdmin = me.role === 'admin';
  const today = todayIso();
  const edit = sp.edit === '1';
  const layout = resolveLayout(me.portal_layout, isAdmin);
  const W = Object.fromEntries(layout.map((w) => [w.id, w]));
  const self = '/';
  const withTask = (id) => `/?task=${id}`;

  const [open, shifts, myTasks, updates, onbItems, docs, doneCnt, week] = await Promise.all([
    getOpenShift(me.id),
    monthShifts(me.id, currentMonth()),
    q(`select t.id, t.title, t.status, t.priority, t.due_date, t.checklist, tp.name as topic, tp.color
       from tasks t left join topics tp on tp.id = t.topic_id
       where t.status <> 'done' and (t.assignee_id = $1 or (t.assignee_id is null and t.created_by = $1))
       order by t.due_date nulls last, case t.priority when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 else 3 end, t.id desc limit 200`, [me.id]),
    q(`select id, title, event_date, description, pinned from events where kind = 'update' order by pinned desc, event_date desc, id desc limit 20`),
    q(`select i.id, i.title, p.done_at from onboarding_items i left join onboarding_progress p on p.item_id = i.id and p.user_id = $1 where i.active order by i.sort, i.id`, [me.id]),
    q(`select id, title, category, mime, created_at from documents order by created_at desc limit 20`),
    one(`select count(*)::int as n from tasks where status = 'done' and (assignee_id = $1 or (assignee_id is null and created_by = $1))`, [me.id]),
    one(`select coalesce(sum(extract(epoch from (coalesce(clock_out, now()) - clock_in))) / 3600, 0)::float as h
         from shifts where user_id = $1 and clock_in >= ($2::timestamp at time zone 'Asia/Jerusalem')`, [me.id, weekStart(today)]),
  ]);
  const sum = summarize(shifts, me, s);
  const [yy, mm] = currentMonth().split('-').map(Number);
  const wd = (me.work_days || [0, 1, 2, 3, 4]).map(Number);
  let workDays = 0;
  for (let d = 1; d <= new Date(Date.UTC(yy, mm, 0)).getUTCDate(); d++) if (wd.includes(new Date(Date.UTC(yy, mm - 1, d)).getUTCDay())) workDays++;
  const required = workDays * Number(me.daily_hours || 0);
  const doneHours = sum.total.hours;
  const hPct = required ? Math.min(100, Math.round((doneHours / required) * 100)) : 0;
  const tDone = doneCnt.n, tOpen = myTasks.length, tPct = tDone + tOpen ? Math.round((tDone / (tDone + tOpen)) * 100) : 0;
  const todayClosed = shifts.filter((x) => x.day === today && x.clock_out).reduce((a, x) => a + hoursBetween(x.clock_in, x.clock_out), 0);
  const due = (t) => (t.due_date ? isoDate(t.due_date) : null);
  const late = myTasks.filter((t) => due(t) && due(t) < today);
  const tabTasks = myTasks;
  const onbDone = onbItems.filter((i) => i.done_at).length;
  const daily = Number(me.daily_hours || 0);
  const todayAll = todayClosed + (open ? hoursBetween(open.clock_in, new Date()) : 0);
  const dayPct = daily ? Math.min(100, Math.round((todayAll / daily) * 100)) : 0;
  const weekTarget = daily * wd.length;
  const overtime = sum.total.ot1 + sum.total.ot2;
  // ציר זמן של היום: 06:00–22:00
  const T0 = 6, T1 = 22;
  const jmin = (d) => { const [h, m] = fmtTime(d).split(':').map(Number); return h + m / 60; };
  const bars = shifts.filter((x) => x.day === today).concat(open && !shifts.some((x) => x.id === open.id) ? [open] : []).map((x) => {
    const a = Math.max(T0, jmin(x.clock_in)), b = Math.min(T1, x.clock_out ? jmin(x.clock_out) : jmin(new Date()));
    return { id: x.id, right: ((a - T0) / (T1 - T0)) * 100, width: Math.max(1, ((b - a) / (T1 - T0)) * 100), live: !x.clock_out };
  });

  const Shell = ({ w, icon, href, link = 'הכל', extra, children }) => (
    <section className={`card widget w-${w.span}`}>
      <div className="card-title"><h2 className="w-title">{w.title}{extra}</h2>{href && <Link href={href} className="w-link">{link}</Link>}</div>
      {children}
    </section>
  );
  const Empty = ({ children }) => <div className="empty" style={{ padding: 12 }}>{children}</div>;

  const render = {
    updates: (w) => (
      <Shell key={w.id} w={w} icon="bell" href={isAdmin ? '/admin/events' : null} link="ניהול">
        {updates.length === 0 ? <Empty>אין עדכונים חדשים</Empty> : (
          <div className="updates">
            {updates.slice(0, w.limit).map((u) => (
              <article key={u.id} className={`update ${u.pinned ? 'pinned' : ''}`}>
                <b>{u.title}</b>
                {u.description && <p>{u.description}</p>}
                <div className="sub" style={{ fontSize: 13 }}>{u.pinned ? 'מוצמד · ' : ''}{fmtPlainDate(u.event_date)}</div>
              </article>
            ))}
          </div>
        )}
      </Shell>
    ),
    my_tasks: (w) => (
      <Shell key={w.id} w={w} icon="tasks" href="/tasks" extra={late.length > 0 && <span className="chip chip-danger">{late.length} באיחור</span>}>
        {tabTasks.length === 0 ? <Empty>אין משימות פתוחות 🎉</Empty> : tabTasks.slice(0, w.limit).map((t) => {
          const isLate = due(t) && due(t) < today;
          return (
            <div key={t.id} className="task-row">
              <form action={setStatusAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="toggle" /><input type="hidden" name="back" value={self} />
                <button className="circle" title="סימון כבוצע" aria-label={`סימון כבוצע: ${t.title}`} /></form>
              <Link href={withTask(t.id)} scroll={false}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 600 }}>{t.title}</span>
                  <span className="sub" style={{ color: isLate ? 'var(--destructive)' : undefined }}>
                    {[due(t) && fmtDue(t.due_date), t.topic].filter(Boolean).join(' · ') || STATUS_LABEL[t.status]}
                  </span>
                </span>
                {['high', 'urgent'].includes(t.priority) && <span className={`chip ${PRIORITY_CHIP[t.priority]}`}>{PRIORITY_LABEL[t.priority]}</span>}
              </Link>
            </div>
          );
        })}
        {tabTasks.length > w.limit && <Link href="/tasks" className="w-link" style={{ display: 'inline-block', marginTop: 8 }}>לכל {tabTasks.length} המשימות</Link>}
        <form action={createTaskAction} className="row" style={{ marginTop: 10, flexWrap: 'nowrap', gap: 8 }}>
          <input type="hidden" name="back" value={self} />
          <input className="input" name="title" required placeholder="משימה חדשה…" aria-label="משימה חדשה" style={{ flex: 1 }} />
          <Submit className="btn">הוספה</Submit>
        </form>
      </Shell>
    ),
    clock: (w) => (
      <Shell key={w.id} w={w} icon="clock" href="/attendance" link="הנוכחות שלי"
        extra={open ? <span className="chip chip-success"><span className="dot" />במשמרת מאז {fmtTime(open.clock_in)}</span> : <span className="chip">לא במשמרת</span>}>
        <div className="today">
          <div>
            <div className="sub">סה״כ היום</div>
            <LiveTimer className="today-time" since={open?.clock_in} baseHours={todayClosed} />
          </div>
          {daily > 0 && (
            <div className="today-prog">
              <div className="spread"><span className="sub">התקדמות מול תקן יומי ({fmtHours(daily)})</span><b>{dayPct}%</b></div>
              <div className="progress"><span style={{ width: `${dayPct}%` }} /></div>
            </div>
          )}
          <form action={open ? clockOutAction : clockInAction}>
            <input type="hidden" name="back" value={self} />
            <Submit className={`btn btn-lg ${open ? '' : 'btn-primary'}`}><Icon name={open ? 'logout' : 'login'} />{open ? 'יציאה ממשמרת' : 'כניסה למשמרת'}</Submit>
          </form>
        </div>
        <div className="tl" aria-label="ציר הזמן של היום">
          <div className="tl-track">{bars.map((b) => <span key={b.id} className={b.live ? 'live' : ''} style={{ right: `${b.right}%`, width: `${b.width}%` }} />)}</div>
          <div className="tl-axis sub"><span>06:00</span><span>10:00</span><span>14:00</span><span>18:00</span><span>22:00</span></div>
        </div>
        <div className="mini3">
          <Link href="/attendance" className="mini"><span className="sub">השבוע</span><span><b>{fmtHours(week.h)}</b>{weekTarget > 0 && <span className="sub"> / {fmtHours(weekTarget)}</span>}</span></Link>
          <Link href="/attendance" className="mini"><span className="sub">החודש</span><span><b>{fmtHours(doneHours)}</b>{required > 0 && <span className="sub"> / {fmtHours(required)}</span>}</span></Link>
          <Link href="/attendance" className="mini"><span className="sub">שעות נוספות</span><b>{fmtHours(overtime)}</b></Link>
        </div>
      </Shell>
    ),
    onboarding: (w) => onbItems.length === 0 ? null : (
      <Shell key={w.id} w={w} icon="checklist" href={isAdmin ? '/admin/onboarding' : null} link="ניהול" extra={<span className="chip">{onbDone}/{onbItems.length}</span>}>
        <div className="progress" style={{ marginBottom: 8 }}><span style={{ width: `${Math.round((onbDone / onbItems.length) * 100)}%` }} /></div>
        {onbDone === onbItems.length ? <Empty>סיימת את כל שלבי הקליטה 🎉</Empty> : onbItems.map((i) => (
          <form key={i.id} action={toggleOnboardingAction} className="check-item">
            <input type="hidden" name="item_id" value={i.id} /><input type="hidden" name="back" value={self} />
            <button className={`circle ${i.done_at ? 'done' : ''}`} style={{ width: 18, height: 18 }} aria-label={i.done_at ? 'בטל סימון' : 'סמן כבוצע'}>{i.done_at && <Icon name="check" size={11} />}</button>
            <span style={{ textDecoration: i.done_at ? 'line-through' : 'none', color: i.done_at ? 'var(--muted-fg)' : undefined }}>{i.title}</span>
          </form>
        ))}
      </Shell>
    ),
    docs: (w) => (
      <Shell key={w.id} w={w} icon="folder" href="/documents">
        {docs.length === 0 ? <Empty>אין מסמכים</Empty> : docs.slice(0, w.limit).map((d) => (
          <div key={d.id} className="list-row">
            <span className="row" style={{ gap: 10, minWidth: 0, flexWrap: 'nowrap' }}>
              <span className="file-ic"><Icon name="file" size={18} /></span>
              <span style={{ minWidth: 0 }}><b style={{ display: 'block', fontWeight: 600 }}>{d.title}</b><span className="sub">{[d.category, fmtRelative(d.created_at)].filter(Boolean).join(' · ')}</span></span>
            </span>
            <FileView src={`/api/files/document/${d.id}`} name={d.title} mime={d.mime} className="btn btn-sm">צפייה</FileView>
          </div>
        ))}
      </Shell>
    ),
  };

  const firstName = me.full_name.split(' ')[0];
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: 'numeric', hour12: false }).format(new Date()));
  const greet = hour < 5 ? 'לילה טוב' : hour < 12 ? 'בוקר טוב' : hour < 17 ? 'צהריים טובים' : hour < 21 ? 'ערב טוב' : 'לילה טוב';

  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div><h1>{greet}, {firstName}</h1><div className="sub">{fmtLong()}</div></div>
        <Link href={edit ? '/' : '/?edit=1'} className={`btn btn-sm ${edit ? 'btn-primary' : ''}`}><Icon name="settings" size={15} />{edit ? 'סיום' : 'התאמה אישית'}</Link>
      </div>

      {edit && (
        <form action={savePortalLayoutAction} className="card" style={{ marginBottom: 14 }}>
          <div className="card-title"><h3>התאמת דף הפורטל</h3><span className="sub" style={{ fontSize: 13 }}>הצגה/הסתרה, סדר (חצים), רוחב ומספר פריטים</span></div>
          {layout.map((w, i) => (
            <div key={w.id} className="cust-row">
              <label className="check" style={{ flex: 1 }}><input type="checkbox" name={`show_${w.id}`} defaultChecked={!w.hidden} />{w.title}{w.adminOnly && <span className="chip" style={{ marginInlineStart: 6 }}>מנהל</span>}</label>
              {w.limit && <label className="sub row" style={{ gap: 4, fontSize: 12.5 }}>פריטים<input className="input" type="number" min="1" max="30" name={`limit_${w.id}`} defaultValue={w.limit} style={{ width: 64 }} /></label>}
              <select className="input" name={`span_${w.id}`} defaultValue={w.span} style={{ width: 96 }} aria-label="רוחב">{Object.entries(SPANS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
              <button className="icon-btn" name="move" value={`${w.id}:-1`} disabled={i === 0} title="למעלה" aria-label="הזזה למעלה" style={{ transform: 'rotate(90deg)' }}><Icon name="arrowR" size={15} /></button>
              <button className="icon-btn" name="move" value={`${w.id}:1`} disabled={i === layout.length - 1} title="למטה" aria-label="הזזה למטה" style={{ transform: 'rotate(-90deg)' }}><Icon name="arrowR" size={15} /></button>
            </div>
          ))}
          <div className="row" style={{ marginTop: 10, gap: 6 }}><Submit>שמירה</Submit><Submit className="btn" name="reset" value="1" confirm="לאפס לפריסת ברירת המחדל?">איפוס</Submit></div>
        </form>
      )}

      {layout.every((w) => w.hidden) ? <div className="card empty">כל הווידג׳טים מוסתרים — לחצו "התאמה אישית" כדי להציג אותם</div> : (
        <div className="portal-grid">{layout.filter((w) => !w.hidden).map((w) => render[w.id]?.(w))}</div>
      )}
      {sp.task && <TaskPanel me={me} id={Number(sp.task)} self={withTask(sp.task)} close={self} />}
    </>
  );
}
