import Link from 'next/link';
import { DateField } from '@/components/DateTime';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { taskScope, subordinateIds } from '@/lib/tasks';
import { fmtDue, isoDate, todayIso, STATUS_LABEL, STATUS_CHIP, PRIORITY_LABEL, PRIORITY_CHIP, LIST_COLORS, initials } from '@/lib/util';
import { createTaskAction, createTopicAction, deleteTopicAction, setStatusAction } from '@/app/actions/tasks';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import AutoSelect from '@/components/AutoSelect';
import TaskPanel from '@/components/TaskPanel';
import KanbanDnD from '@/components/KanbanDnD';
import NotifyPreview from '@/components/NotifyPreview';

const STATUS_FILTERS = [['active', 'פעילות'], ['all', 'הכל'], ...Object.entries(STATUS_LABEL)];

function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export default async function TasksPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const isAdmin = me.role === 'admin';
  const team = isAdmin ? [] : await subordinateIds(me.id);
  const canPick = isAdmin || team.length > 0;
  const f = {
    list: sp.list || '',
    status: STATUS_FILTERS.some(([k]) => k === sp.status) ? sp.status : 'active',
    view: sp.view === 'kanban' ? 'kanban' : 'list',
    q: (sp.q || '').trim(),
    who: canPick && sp.who ? String(Number(sp.who) || '') : '',
    late: sp.late === '1', week: sp.week === '1', high: sp.high === '1',
    task: sp.task ? String(Number(sp.task) || '') : '',
  };
  const qs = (o) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...o })) {
      if (v === true) p.set(k, '1');
      else if (v && !(k === 'status' && v === 'active') && !(k === 'view' && v === 'list')) p.set(k, v);
    }
    const s = p.toString();
    return s ? `/tasks?${s}` : '/tasks';
  };
  const here = qs({});
  const listUrl = qs({ task: '' });

  const params = [me.id];
  let where = taskScope(me);
  if (f.who) { params.push(Number(f.who)); where += ` and t.assignee_id = $${params.length}`; }
  const [all, topics, users] = await Promise.all([
    q(
      `select t.id, t.title, t.status, t.priority, t.due_date, t.topic_id, t.checklist, a.full_name as assignee_name,
         (select count(*)::int from task_comments c where c.task_id = t.id) as comments,
         (select count(*)::int from task_attachments x where x.task_id = t.id) as files
       from tasks t left join users a on a.id = t.assignee_id
       where ${where}
       order by (t.status = 'done'), t.due_date nulls last, t.id desc limit 1000`,
      params
    ),
    q(`select id, name, color from topics order by sort, name`),
    canPick ? q(`select id, full_name from users where active and ($1 or id = any($2::int[])) order by full_name`, [isAdmin, [...team, me.id]]) : [],
  ]);

  const today = todayIso();
  const weekEnd = addDays(today, 6);
  const due = (t) => (t.due_date ? isoDate(t.due_date) : null);
  const isLate = (t) => due(t) && due(t) < today && t.status !== 'done';
  const inList = (t) => !f.list || (f.list === 'none' ? !t.topic_id : String(t.topic_id) === f.list);
  const listBase = all.filter(inList);
  const lateCount = listBase.filter(isLate).length;
  const tasks = listBase.filter((t) => {
    if (f.view === 'list' || f.status !== 'active') {
      if (f.status === 'active' && t.status === 'done') return false;
      if (!['active', 'all'].includes(f.status) && t.status !== f.status) return false;
    }
    if (f.q && !t.title.toLowerCase().includes(f.q.toLowerCase())) return false;
    if (f.late && !isLate(t)) return false;
    if (f.week && !(due(t) && due(t) >= today && due(t) <= weekEnd)) return false;
    if (f.high && !['high', 'urgent'].includes(t.priority)) return false;
    return true;
  });
  const openIn = (pred) => all.filter((t) => t.status !== 'done' && pred(t)).length;
  const topicById = Object.fromEntries(topics.map((t) => [t.id, t]));
  const current = f.list === 'none' ? { name: 'ללא רשימה' } : topicById[f.list];

  const Meta = ({ t }) => {
    const cl = Array.isArray(t.checklist) ? t.checklist : [];
    const d = due(t);
    return (
      <span className="row sub" style={{ gap: 8, fontSize: 12.5, marginTop: 2, flexWrap: 'wrap' }}>
        {t.assignee_name && <span className="row" style={{ gap: 4 }}><span className="avatar" style={{ width: 18, height: 18, fontSize: 9 }}>{initials(t.assignee_name)}</span>{t.assignee_name}</span>}
        {!f.list && t.topic_id && topicById[t.topic_id] && <span className="row" style={{ gap: 4 }}><span className={`dot dot-${topicById[t.topic_id].color}`} />{topicById[t.topic_id].name}</span>}
        {cl.length > 0 && <span className="row" style={{ gap: 2 }}><Icon name="checklist" size={12} />{cl.filter((i) => i.done).length}/{cl.length}</span>}
        {t.comments > 0 && <span>{t.comments} תגובות</span>}
        {t.files > 0 && <span className="row" style={{ gap: 2 }}><Icon name="clip" size={12} />{t.files}</span>}
        {d && <span className={isLate(t) ? 'chip chip-danger' : ''}>{isLate(t) ? 'באיחור · ' : <Icon name="calendar" size={12} />}{fmtDue(d)}</span>}
      </span>
    );
  };
  const DoneCircle = ({ t }) => (
    <form action={setStatusAction}>
      <input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="toggle" /><input type="hidden" name="back" value={here} />
      <button className={`circle ${t.status === 'done' ? 'done' : ''}`} title={t.status === 'done' ? 'סמן כלא הושלמה' : 'סמן כהושלמה'} aria-label={t.status === 'done' ? 'סמן כלא הושלמה' : 'סמן כהושלמה'}>
        {t.status === 'done' && <Icon name="check" size={12} />}
      </button>
    </form>
  );

  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div>
          <h1>{current ? current.name : 'משימות'}</h1>
          <div className="sub">{isAdmin ? 'כל המשימות בארגון' : team.length ? 'המשימות שלך ושל הצוות שלך' : 'המשימות שלך'} · {tasks.length} מוצגות</div>
        </div>
        <details className="inline" style={{ position: 'relative' }}>
          <summary className="btn btn-primary"><Icon name="plus" size={16} />משימה חדשה</summary>
          <form action={createTaskAction} className="card" style={{ marginTop: 8, width: 'min(520px, 92vw)', position: 'absolute', insetInlineEnd: 0, top: '100%', zIndex: 15 }}>
            <input type="hidden" name="back" value={listUrl} />
            <div className="form-grid">
              <div className="field full"><label>כותרת</label><input className="input" name="title" required /></div>
              <div className="field"><label>רשימה</label>
                <select className="input" name="topic_id" defaultValue={topicById[f.list] ? f.list : ''}><option value="">ללא רשימה</option>{topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
              {canPick && <div className="field"><label>אחראי</label>
                <select className="input" name="assignee_id" defaultValue=""><option value="">ללא</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></div>}
              <div className="field"><label>תאריך יעד</label><DateField name="due_date" placeholder="ללא תאריך יעד" /></div>
              {canPick && <div className="field full sub row" style={{ fontSize: 12.5, gap: 4 }}><NotifyPreview title="משימה חדשה: {title}" body={`הוקצתה לך ע״י ${me.full_name}`} link="/tasks" recipients="{assignee_id}" />האחראי יקבל התראה ומייל</div>}
              <div className="field"><label>עדיפות</label>
                <select className="input" name="priority" defaultValue="medium">{Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <div className="field full"><label>תיאור</label><textarea className="input" name="description" /></div>
            </div>
            <div style={{ marginTop: 10 }}><Submit>יצירה</Submit></div>
          </form>
        </details>
      </div>

      <div className="tasks-layout">
        <nav className="card list-nav" aria-label="רשימות משימות">
          <Link href={qs({ list: '' })} className={!f.list ? 'on' : ''}><Icon name="tasks" size={15} />כל המשימות<span className="n">{openIn(() => true)}</span></Link>
          <h4>רשימות</h4>
          {topics.map((t) => (
            <Link key={t.id} href={qs({ list: String(t.id) })} className={f.list === String(t.id) ? 'on' : ''}>
              <span className={`dot dot-${t.color}`} />{t.name}<span className="n">{openIn((x) => x.topic_id === t.id)}</span>
            </Link>
          ))}
          <Link href={qs({ list: 'none' })} className={f.list === 'none' ? 'on' : ''}><span className="dot" style={{ opacity: 0.4 }} />ללא רשימה<span className="n">{openIn((x) => !x.topic_id)}</span></Link>
          {isAdmin && (
            <details style={{ marginTop: 8 }}>
              <summary className="sub" style={{ cursor: 'pointer', padding: '4px 10px', fontSize: 13 }}>+ רשימה חדשה</summary>
              <form action={createTopicAction} className="stack" style={{ padding: '6px 4px', gap: 6 }}>
                <input className="input" name="name" placeholder="שם הרשימה" required />
                <select className="input" name="color" defaultValue="neutral">{Object.entries(LIST_COLORS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <Submit className="btn btn-sm">הוספה</Submit>
              </form>
            </details>
          )}
          {isAdmin && topicById[f.list] && (
            <form action={deleteTopicAction} style={{ padding: '6px 10px' }}>
              <input type="hidden" name="id" value={f.list} />
              <Submit className="btn btn-sm btn-danger" confirm={`למחוק את הרשימה "${current.name}"? המשימות יעברו ל"ללא רשימה"`}><Icon name="trash" size={13} />מחיקת הרשימה</Submit>
            </form>
          )}
        </nav>

        <div style={{ minWidth: 0 }}>
          <form className="row" style={{ gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
            {f.list && <input type="hidden" name="list" value={f.list} />}
            {f.view === 'kanban' && <input type="hidden" name="view" value="kanban" />}
            {['late', 'week', 'high'].map((k) => f[k] && <input key={k} type="hidden" name={k} value="1" />)}
            <input className="input" name="q" defaultValue={f.q} placeholder="חיפוש משימה..." style={{ flex: 1, minWidth: 160 }} />
            <select className="input" name="status" defaultValue={f.status} style={{ width: 130 }}>{STATUS_FILTERS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            {canPick && <select className="input" name="who" defaultValue={f.who} style={{ width: 150 }}><option value="">{isAdmin ? 'כל העובדים' : 'אני והצוות שלי'}</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select>}
            <button className="btn btn-sm">סינון</button>
          </form>
          <div className="spread" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
            <div className="row" style={{ gap: 6 }}>
              <Link href={qs({ late: !f.late })} className={`chip ${f.late ? 'chip-danger' : ''}`}>באיחור · {lateCount}</Link>
              <Link href={qs({ week: !f.week })} className={`chip ${f.week ? 'chip-primary' : ''}`}>השבוע</Link>
              <Link href={qs({ high: !f.high })} className={`chip ${f.high ? 'chip-primary' : ''}`}>עדיפות גבוהה</Link>
              {(f.q || f.status !== 'active' || f.who || f.late || f.week || f.high) && <Link href={qs({ q: '', status: 'active', who: '', late: false, week: false, high: false })} className="sub" style={{ fontSize: 13 }}>ניקוי</Link>}
            </div>
            <nav className="tabs" aria-label="תצוגה">
              <Link href={qs({ view: 'list' })} className={f.view === 'list' ? 'on' : ''}><Icon name="list" size={14} />רשימה</Link>
              <Link href={qs({ view: 'kanban' })} className={f.view === 'kanban' ? 'on' : ''}><Icon name="kanban" size={14} />קנבן</Link>
            </nav>
          </div>

          {f.view === 'list' ? (
            tasks.length === 0 ? <div className="card empty">אין משימות להצגה</div> : (
              <div className="card">
                {tasks.map((t) => (
                  <div key={t.id} className="task-row">
                    <DoneCircle t={t} />
                    <Link href={qs({ task: String(t.id) })} scroll={false}>
                      <span style={{ minWidth: 0 }}>
                        <span style={{ fontWeight: 500, textDecoration: t.status === 'done' ? 'line-through' : 'none', color: t.status === 'done' ? 'var(--muted-fg)' : undefined }}>{t.title}</span>
                        <Meta t={t} />
                      </span>
                      <span className="row" style={{ gap: 6, flexShrink: 0 }}>
                        {['high', 'urgent'].includes(t.priority) && <span className={`chip ${PRIORITY_CHIP[t.priority]}`}>{PRIORITY_LABEL[t.priority]}</span>}
                        <span className={`chip ${STATUS_CHIP[t.status]}`}>{STATUS_LABEL[t.status]}</span>
                      </span>
                    </Link>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="kanban">
              <KanbanDnD formId="kanban-move" />
              <form id="kanban-move" action={setStatusAction} hidden><input name="id" defaultValue="" /><input name="status" defaultValue="" /><input type="hidden" name="back" value={here} /></form>
              {Object.entries(STATUS_LABEL).map(([s, label]) => {
                const col = tasks.filter((t) => t.status === s);
                return (
                  <div key={s} className={`kcol ${s}`} data-status={s}>
                    <div className="spread"><b style={{ fontSize: 14 }}>{label}</b><span className="chip">{col.length}</span></div>
                    {col.map((t) => (
                      <div key={t.id} className="kcard" data-id={t.id} data-status={s} style={{ opacity: s === 'done' ? 0.65 : 1 }}>
                        <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
                          <DoneCircle t={t} />
                          <Link href={qs({ task: String(t.id) })} scroll={false} style={{ flex: 1, minWidth: 0, fontWeight: 500, fontSize: 14, textDecoration: s === 'done' ? 'line-through' : 'none' }}>{t.title}</Link>
                        </div>
                        <Meta t={t} />
                        <div className="spread" style={{ marginTop: 8 }}>
                          <span className={`chip ${PRIORITY_CHIP[t.priority]}`}>{PRIORITY_LABEL[t.priority]}</span>
                          <form action={setStatusAction}>
                            <input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={here} />
                            <AutoSelect name="status" defaultValue={s} aria-label="העברה לסטטוס">{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</AutoSelect>
                          </form>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {f.task && <TaskPanel me={me} id={Number(f.task)} self={here} close={listUrl} />}
    </>
  );
}
