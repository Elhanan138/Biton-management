import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { getSettings } from '@/lib/server';
import { getOpenShift, monthShifts, summarize } from '@/lib/attendance';
import { upcoming, whenLabel } from '@/lib/people';
import { taskScope } from '@/lib/tasks';
import { currentMonth, todayIso, fmtLong, fmtHours, fmtPlainDate, hoursBetween, STATUS_LABEL, initials, fmtTime, isoDate } from '@/lib/util';
import ClockCard from '@/components/ClockCard';
import Flash from '@/components/Flash';
import Icon from '@/components/Icon';

export default async function Home({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const s = await getSettings();
  const isAdmin = me.role === 'admin';
  const month = currentMonth();
  const today = todayIso();
  const [open, shifts] = await Promise.all([getOpenShift(me.id), monthShifts(me.id, month)]);
  const sum = summarize(shifts, me, s);
  const todayClosed = shifts.filter((x) => x.day === today && x.clock_out).reduce((a, x) => a + hoursBetween(x.clock_in, x.clock_out), 0);

  const tasks = await q(
    `select t.id, t.title, t.due_date, t.status, t.priority, tp.name as topic
     from tasks t left join topics tp on tp.id = t.topic_id
     where t.status <> 'done' and (t.assignee_id = $1 or (t.assignee_id is null and t.created_by = $1))
     order by t.due_date nulls last, t.id desc limit 6`,
    [me.id]
  );
  const openTasks = await one(`select count(*)::int as n from tasks t where t.status <> 'done' and t.assignee_id = $1`, [me.id]);
  const events = await upcoming(21);
  const onb = await one(
    `select (select count(*)::int from onboarding_items where active) as total,
            (select count(*)::int from onboarding_progress p join onboarding_items i on i.id = p.item_id where i.active and p.user_id = $1) as done`,
    [me.id]
  );
  let live = [], pending = 0;
  if (isAdmin) {
    live = await q(`select s.clock_in, u.full_name, u.country from shifts s join users u on u.id = s.user_id where s.clock_out is null order by s.clock_in`);
    pending = (await one(`select count(*)::int as n from correction_requests where status = 'pending'`)).n;
  }
  const firstName = me.full_name.split(' ')[0];

  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div><h1>שלום, {firstName}</h1><div className="sub">{fmtLong()}</div></div>
      </div>

      <div className="grid g2 collapse">
        <div className="stack">
          <ClockCard open={open} todayClosedHours={todayClosed} />
          <div className="grid g2">
            <Link href="/attendance" className="kpi"><div className="l">שעות החודש</div><div className="v">{fmtHours(sum.total.hours)}</div></Link>
            <Link href="/tasks" className="kpi"><div className="l">משימות פתוחות</div><div className="v">{openTasks.n}</div></Link>
          </div>
          {onb.total > 0 && onb.done < onb.total && (
            <Link href="/onboarding" className="card" style={{ display: 'block' }}>
              <div className="spread" style={{ marginBottom: 8 }}><h3>קליטה לארגון</h3><span className="sub">{onb.done}/{onb.total}</span></div>
              <div className="progress"><div style={{ width: `${Math.round((onb.done / onb.total) * 100)}%` }} /></div>
            </Link>
          )}
        </div>

        <div className="stack">
          {isAdmin && (
            <div className="card">
              <div className="card-title"><h3>במשמרת עכשיו <span className="chip chip-primary">{live.length}</span></h3>
                <Link href="/admin/live" className="sub">הכל</Link></div>
              {live.length === 0 ? <div className="empty" style={{ padding: 10 }}>אף אחד לא במשמרת</div> :
                live.slice(0, 5).map((l, i) => (
                  <div key={i} className="list-row"><span className="row" style={{ gap: 8 }}><span className="avatar">{initials(l.full_name)}</span>{l.full_name}{l.country && <span className="sub">· {l.country}</span>}</span><span className="sub">מ-{fmtTime(l.clock_in)}</span></div>
                ))}
              {pending > 0 && <Link href="/requests" className="btn btn-sm" style={{ marginTop: 10 }}><Icon name="inbox" size={15} />{pending} בקשות תיקון ממתינות</Link>}
            </div>
          )}
          <div className="card">
            <div className="card-title"><h3>המשימות שלי</h3><Link href="/tasks" className="sub" style={{ color: 'var(--primary)' }}>הכל</Link></div>
            {tasks.length === 0 ? <div className="empty" style={{ padding: 10 }}>אין משימות פתוחות</div> :
              tasks.map((t) => {
                const due = t.due_date ? fmtPlainDate(t.due_date) : null;
                const late = t.due_date && isoDate(t.due_date) < today;
                const isToday = t.due_date && isoDate(t.due_date) === today;
                return (
                  <Link key={t.id} href={`/tasks?task=${t.id}`} className="list-row">
                    <span>{t.title}{t.topic && <span className="sub"> · {t.topic}</span>}</span>
                    {due ? <span className={`chip ${late ? 'chip-danger' : isToday ? 'chip-warning' : ''}`}>{late ? 'באיחור' : isToday ? 'היום' : due}</span>
                      : <span className="chip">{STATUS_LABEL[t.status]}</span>}
                  </Link>
                );
              })}
          </div>
          <div className="card">
            <div className="card-title"><h3>ימי הולדת ואירועים</h3><Link href="/events" className="sub">הכל</Link></div>
            {events.length === 0 ? <div className="empty" style={{ padding: 10 }}>אין אירועים בשבועות הקרובים</div> :
              events.slice(0, 5).map((e, i) => (
                <div key={i} className="list-row">
                  <span className="row" style={{ gap: 8 }}><Icon name={e.kind === 'birthday' ? 'cake' : 'calendar'} style={{ color: 'var(--primary)' }} />
                    {e.kind === 'birthday' ? `יום הולדת ל${e.title}` : e.title}</span>
                  <span className={`chip ${e.diff === 0 ? 'chip-primary' : ''}`}>{whenLabel(e.diff)}</span>
                </div>
              ))}
          </div>
        </div>
      </div>
    </>
  );
}
