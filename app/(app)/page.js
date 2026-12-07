import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { getSettings } from '@/lib/server';
import { getOpenShift, monthShifts, summarize } from '@/lib/attendance';
import { upcoming, whenLabel } from '@/lib/people';
import { resolveLayout } from '@/lib/portal';
import { currentMonth, todayIso, fmtLong, fmtHours, fmtDue, fmtPlainDate, fmtRelative, fmtTime, hoursBetween, isoDate, initials, STATUS_LABEL, STATUS_CHIP, PRIORITY_LABEL, PRIORITY_CHIP } from '@/lib/util';
import { setStatusAction, createTaskAction } from '@/app/actions/tasks';
import { toggleOnboardingAction } from '@/app/actions/org';
import { savePortalLayoutAction } from '@/app/actions/portal';
import ClockCard from '@/components/ClockCard';
import TaskPanel from '@/components/TaskPanel';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';

// דף הפורטל — ווידג'טים בהתאמה אישית (בהשראת "דף הבית" של Blossom PM)
export default async function Portal({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const s = await getSettings();
  const isAdmin = me.role === 'admin';
  const today = todayIso();
  const weekEnd = new Date(Date.parse(today + 'T12:00:00Z') + 6 * 86400000).toISOString().slice(0, 10);
  const mt = ['today', 'week', 'all'].includes(sp.mt) ? sp.mt : 'today';
  const edit = sp.edit === '1';
  const layout = resolveLayout(me.portal_layout, isAdmin);
  const W = Object.fromEntries(layout.map((w) => [w.id, w]));
  const self = `/${mt !== 'today' ? `?mt=${mt}` : ''}`;
  const withTask = (id) => `/?${new URLSearchParams({ ...(mt !== 'today' ? { mt } : {}), task: id })}`;

  const [open, shifts, myTasks, events, updates, onbItems, docs, counts, reminders] = await Promise.all([
    getOpenShift(me.id),
    monthShifts(me.id, currentMonth()),
    q(`select t.id, t.title, t.status, t.priority, t.due_date, t.checklist, tp.name as topic, tp.color
       from tasks t left join topics tp on tp.id = t.topic_id
       where t.status <> 'done' and (t.assignee_id = $1 or (t.assignee_id is null and t.created_by = $1))
       order by t.due_date nulls last, case t.priority when 'urgent' then 0 when 'high' then 1 when 'medium' then 2 else 3 end, t.id desc limit 200`, [me.id]),
    upcoming(30),
    q(`select id, title, event_date, description, pinned from events where kind = 'update' order by pinned desc, event_date desc, id desc limit 20`),
    q(`select i.id, i.title, p.done_at from onboarding_items i left join onboarding_progress p on p.item_id = i.id and p.user_id = $1 where i.active order by i.sort, i.id`, [me.id]),
    q(`select id, title, category, mime, created_at from documents order by created_at desc limit 20`),
    one(`select (select count(*)::int from notifications where user_id = $1 and read_at is null) as unread,
       (select count(*)::int from correction_requests where status = 'pending' and ($2 or user_id = $1)) as pending,
       (select count(*)::int from tasks where status <> 'done' and assignee_id is null) as unassigned`, [me.id, isAdmin]),
    q(`select r.remind_at, t.id, t.title from task_reminders r join tasks t on t.id = r.task_id
       where r.user_id = $1 and r.sent_at is null and r.remind_at < (($2::date + 1)::timestamp at time zone 'Asia/Jerusalem') order by r.remind_at limit 10`, [me.id, today]),
  ]);
  const live = isAdmin ? await q(`select s.clock_in, u.full_name, u.country from shifts s join users u on u.id = s.user_id where s.clock_out is null order by s.clock_in`) : [];
  const sum = summarize(shifts, me, s);
  const todayClosed = shifts.filter((x) => x.day === today && x.clock_out).reduce((a, x) => a + hoursBetween(x.clock_in, x.clock_out), 0);
  const due = (t) => (t.due_date ? isoDate(t.due_date) : null);
  const late = myTasks.filter((t) => due(t) && due(t) < today);
  const stuck = myTasks.filter((t) => t.status === 'stuck');
  const tabTasks = myTasks.filter((t) => mt === 'all' || (due(t) && due(t) <= (mt === 'today' ? today : weekEnd)));
  const onbDone = onbItems.filter((i) => i.done_at).length;
  const longShift = open && hoursBetween(open.clock_in, new Date()) > 12;

  const attention = [
    ...late.slice(0, 5).map((t) => ({ icon: 'clock', tone: 'danger', text: `באיחור: ${t.title}`, sub: fmtDue(t.due_date), href: withTask(t.id) })),
    ...stuck.slice(0, 3).map((t) => ({ icon: 'tasks', tone: 'danger', text: `תקועה: ${t.title}`, href: withTask(t.id) })),
    ...reminders.map((r) => ({ icon: 'bell', tone: 'warning', text: `תזכורת: ${r.title}`, sub: fmtTime(r.remind_at), href: withTask(r.id) })),
    ...(longShift ? [{ icon: 'clock', tone: 'warning', text: 'המשמרת פתוחה יותר מ-12 שעות — שכחת לצאת?', href: '/attendance' }] : []),
    ...(counts.pending ? [{ icon: 'inbox', tone: 'warning', text: isAdmin ? `${counts.pending} בקשות תיקון ממתינות לאישור` : `${counts.pending} בקשות תיקון שלך ממתינות`, href: '/requests' }] : []),
    ...(isAdmin && counts.unassigned ? [{ icon: 'user', tone: '', text: `${counts.unassigned} משימות פתוחות בלי אחראי`, href: '/tasks' }] : []),
    ...(onbItems.length && onbDone < onbItems.length ? [{ icon: 'checklist', tone: '', text: `קליטה לארגון: ${onbDone}/${onbItems.length} הושלמו`, href: '/' }] : []),
  ];

  const Shell = ({ w, icon, href, link = 'הכל', extra, children }) => (
    <section className={`card widget ${w.span === 'full' ? 'w-full' : ''}`}>
      <div className="card-title"><h3 className="row" style={{ gap: 6 }}><Icon name={icon} size={16} style={{ color: 'var(--primary)' }} />{w.title}{extra}</h3>{href && <Link href={href} className="sub" style={{ color: 'var(--primary)', fontSize: 13 }}>{link}</Link>}</div>
      {children}
    </section>
  );
  const Empty = ({ children }) => <div className="empty" style={{ padding: 12 }}>{children}</div>;

  const render = {
    stats: (w) => (
      <div key={w.id} className={`w-full kpis ${w.span === 'full' ? '' : 'w-half'}`}>
        <Link href="/attendance" className="kpi"><div className="l">שעות החודש</div><div className="v">{fmtHours(sum.total.hours)}</div></Link>
        <Link href="/tasks" className="kpi"><div className="l">משימות פתוחות</div><div className="v">{myTasks.length}</div></Link>
        <Link href="/tasks?late=1" className="kpi"><div className="l">באיחור</div><div className="v" style={{ color: late.length ? 'var(--destructive)' : undefined }}>{late.length}</div></Link>
        <Link href="/notifications" className="kpi"><div className="l">התראות חדשות</div><div className="v">{counts.unread}</div></Link>
        {isAdmin && <Link href="/admin/live" className="kpi"><div className="l">במשמרת עכשיו</div><div className="v">{live.length}</div></Link>}
      </div>
    ),
    updates: (w) => (
      <Shell key={w.id} w={w} icon="bell" href={isAdmin ? '/admin/events' : null} link="ניהול">
        {updates.length === 0 ? <Empty>אין עדכונים חדשים</Empty> : (
          <div className="updates">
            {updates.slice(0, w.limit).map((u) => (
              <article key={u.id} className={`update ${u.pinned ? 'pinned' : ''}`}>
                <div className="sub" style={{ fontSize: 12 }}>{u.pinned ? '📌 מוצמד · ' : ''}{fmtPlainDate(u.event_date)}</div>
                <b>{u.title}</b>
                {u.description && <p>{u.description}</p>}
              </article>
            ))}
          </div>
        )}
      </Shell>
    ),
    my_tasks: (w) => (
      <Shell key={w.id} w={w} icon="tasks" href="/tasks" extra={<span className="chip">{myTasks.length}</span>}>
        <div className="row" style={{ gap: 4, marginBottom: 6 }}>
          {[['today', `היום${late.length ? ' + באיחור' : ''}`], ['week', 'השבוע'], ['all', 'כל הפתוחות']].map(([k, l]) => (
            <Link key={k} href={k === 'today' ? '/' : `/?mt=${k}`} scroll={false} className={`chip ${mt === k ? 'chip-primary' : ''}`}>{l}</Link>))}
        </div>
        {tabTasks.length === 0 ? <Empty>{mt === 'today' ? 'אין משימות להיום 🎉' : 'אין משימות'}</Empty> : tabTasks.slice(0, w.limit).map((t) => {
          const cl = Array.isArray(t.checklist) ? t.checklist : [];
          const isLate = due(t) && due(t) < today;
          return (
            <div key={t.id} className="task-row">
              <form action={setStatusAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="toggle" /><input type="hidden" name="back" value={self} />
                <button className="circle" title="סמן כהושלמה" aria-label="סמן כהושלמה" /></form>
              <Link href={withTask(t.id)} scroll={false}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ fontWeight: 500 }}>{t.title}</span>
                  <span className="row sub" style={{ gap: 8, fontSize: 12 }}>
                    {t.topic && <span className="row" style={{ gap: 4 }}><span className={`dot dot-${t.color}`} />{t.topic}</span>}
                    {cl.length > 0 && <span className="row" style={{ gap: 2 }}><Icon name="checklist" size={12} />{cl.filter((i) => i.done).length}/{cl.length}</span>}
                    {t.status !== 'not_started' && <span className={`chip ${STATUS_CHIP[t.status]}`} style={{ fontSize: 11 }}>{STATUS_LABEL[t.status]}</span>}
                  </span>
                </span>
                <span className="row" style={{ gap: 4, flexShrink: 0 }}>
                  {['high', 'urgent'].includes(t.priority) && <span className={`chip ${PRIORITY_CHIP[t.priority]}`}>{PRIORITY_LABEL[t.priority]}</span>}
                  {due(t) && <span className={`chip ${isLate ? 'chip-danger' : due(t) === today ? 'chip-warning' : ''}`}>{fmtDue(t.due_date)}</span>}
                </span>
              </Link>
            </div>
          );
        })}
        {tabTasks.length > w.limit && <Link href="/tasks" className="sub" style={{ fontSize: 13 }}>ועוד {tabTasks.length - w.limit}…</Link>}
        <form action={createTaskAction} className="row" style={{ marginTop: 8, flexWrap: 'nowrap', gap: 6 }}>
          <input type="hidden" name="back" value={self} /><input type="hidden" name="due_date" value={mt === 'today' ? today : ''} />
          <input className="input" name="title" required placeholder={mt === 'today' ? '+ משימה מהירה להיום' : '+ משימה מהירה'} style={{ flex: 1 }} />
          <Submit className="btn btn-sm">הוספה</Submit>
        </form>
      </Shell>
    ),
    clock: (w) => <div key={w.id} className={`widget ${w.span === 'full' ? 'w-full' : ''}`}><ClockCard open={open} todayClosedHours={todayClosed} /></div>,
    attention: (w) => (
      <Shell key={w.id} w={w} icon="inbox" extra={attention.length > 0 && <span className="chip chip-danger">{attention.length}</span>}>
        {attention.length === 0 ? <Empty>הכל מטופל ✓</Empty> : attention.slice(0, w.limit).map((a, i) => (
          <Link key={i} href={a.href} scroll={false} className="list-row">
            <span className="row" style={{ gap: 8, flexWrap: 'nowrap', minWidth: 0 }}><span className={`att-ic ${a.tone}`}><Icon name={a.icon} size={14} /></span><span>{a.text}</span></span>
            {a.sub && <span className="sub" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{a.sub}</span>}
          </Link>
        ))}
      </Shell>
    ),
    events: (w) => (
      <Shell key={w.id} w={w} icon="cake" href={isAdmin ? '/admin/events' : null} link="ניהול">
        {events.length === 0 ? <Empty>אין אירועים ב-30 הימים הקרובים</Empty> : events.slice(0, w.limit).map((e, i) => (
          <div key={i} className="list-row" style={{ alignItems: 'flex-start' }}>
            <span className="row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              <span className="avatar" style={{ borderRadius: 8, width: 28, height: 28 }}>{e.kind === 'birthday' ? (e.diff === 0 ? '🎂' : initials(e.title)) : <Icon name="calendar" size={14} />}</span>
              <span><span style={{ fontWeight: 500 }}>{e.kind === 'birthday' ? `יום הולדת ל${e.title}` : e.title}</span>
                <div className="sub" style={{ fontSize: 12 }}>{fmtPlainDate(e.date)}</div>
                {e.description && <div style={{ fontSize: 13 }}>{e.description}</div>}</span>
            </span>
            <span className={`chip ${e.diff === 0 ? 'chip-primary' : ''}`}>{whenLabel(e.diff)}</span>
          </div>
        ))}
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
    live: (w) => (
      <Shell key={w.id} w={w} icon="live" href="/admin/live" extra={<span className="chip chip-primary">{live.length}</span>}>
        {live.length === 0 ? <Empty>אף אחד לא במשמרת</Empty> : live.slice(0, w.limit).map((l, i) => (
          <div key={i} className="list-row"><span className="row" style={{ gap: 8 }}><span className="avatar">{initials(l.full_name)}</span>{l.full_name}{l.country && <span className="sub">· {l.country}</span>}</span><span className="sub">מ-{fmtTime(l.clock_in)}</span></div>
        ))}
      </Shell>
    ),
    docs: (w) => (
      <Shell key={w.id} w={w} icon="folder" href="/documents">
        {docs.length === 0 ? <Empty>אין מסמכים</Empty> : docs.slice(0, w.limit).map((d) => (
          <a key={d.id} href={`/api/files/document/${d.id}`} className="list-row">
            <span className="row" style={{ gap: 8, minWidth: 0 }}><Icon name="file" size={15} />{d.title}<span className="sub">· {d.category}</span></span>
            <span className="sub" style={{ fontSize: 12 }}>{fmtRelative(d.created_at)}</span>
          </a>
        ))}
      </Shell>
    ),
    quick: (w) => (
      <Shell key={w.id} w={w} icon="more">
        <div className="quick">
          {[['/tasks', 'tasks', 'משימות'], ['/attendance', 'clock', 'הנוכחות שלי'], ['/requests', 'inbox', 'בקשת תיקון שעות'], ['/payslips', 'wallet', 'תלושי שכר'], ['/documents', 'folder', 'מסמכים ונהלים'], ['/profile', 'user', 'הפרופיל שלי'],
            ...(isAdmin ? [['/admin/users/new', 'plus', 'עובד חדש'], ['/admin/events', 'bell', 'פרסום עדכון'], ['/admin/reports', 'chart', 'דוחות'], ['/admin/team', 'users', 'הצוות שלי']] : [])].map(([h, ic, l]) => (
            <Link key={h} href={h} className="quick-tile"><Icon name={ic} size={18} />{l}</Link>))}
        </div>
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
        <div><h1>{greet}, {firstName}</h1><div className="sub">{fmtLong()}{myTasks.length ? ` · ${tabTasks.length} משימות ${mt === 'today' ? 'להיום' : mt === 'week' ? 'השבוע' : 'פתוחות'}` : ''}</div></div>
        <Link href={edit ? '/' : '/?edit=1'} className={`btn btn-sm ${edit ? 'btn-primary' : ''}`}><Icon name="settings" size={15} />{edit ? 'סיום' : 'התאמה אישית'}</Link>
      </div>

      {edit && (
        <form action={savePortalLayoutAction} className="card" style={{ marginBottom: 14 }}>
          <div className="card-title"><h3>התאמת דף הפורטל</h3><span className="sub" style={{ fontSize: 13 }}>הצגה/הסתרה, סדר (חצים), רוחב ומספר פריטים</span></div>
          {layout.map((w, i) => (
            <div key={w.id} className="cust-row">
              <label className="check" style={{ flex: 1 }}><input type="checkbox" name={`show_${w.id}`} defaultChecked={!w.hidden} />{w.title}{w.adminOnly && <span className="chip" style={{ marginInlineStart: 6 }}>מנהל</span>}</label>
              {w.limit && <label className="sub row" style={{ gap: 4, fontSize: 12.5 }}>פריטים<input className="input" type="number" min="1" max="30" name={`limit_${w.id}`} defaultValue={w.limit} style={{ width: 64 }} /></label>}
              <select className="input" name={`span_${w.id}`} defaultValue={w.span} style={{ width: 96 }} aria-label="רוחב"><option value="half">חצי</option><option value="full">מלא</option></select>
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
