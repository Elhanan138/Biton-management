import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { taskScope, subordinateIds, visibleTopicsSql } from '@/lib/tasks';
import { SearchBox, ParamSelect } from '@/components/Filters';
import { fmtDue, isoDate, todayIso, STATUS_LABEL, STATUS_CHIP, PRIORITY_LABEL, PRIORITY_CHIP, LIST_COLORS, initials } from '@/lib/util';
import { createTaskAction, createTopicAction, deleteTopicAction, setStatusAction, shareTopicAction, unshareTopicAction, renameTopicAction } from '@/app/actions/tasks';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import Pager from '@/components/Pager';
import { paginate } from '@/lib/paging';
import SheetClose from '@/components/SheetClose';
import AutoSelect from '@/components/AutoSelect';
import TaskPanel from '@/components/TaskPanel';
import KanbanDnD from '@/components/KanbanDnD';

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
  const team = await subordinateIds(me.id);
  const canPick = isAdmin || team.length > 0;
  const f = {
    list: sp.list || '',
    status: STATUS_FILTERS.some(([k]) => k === sp.status) ? sp.status : 'active',
    view: sp.view === 'kanban' ? 'kanban' : 'list',
    q: (sp.q || '').trim(),
    who: canPick && sp.who ? String(Number(sp.who) || '') : '',
    pri: Object.keys(PRIORITY_LABEL).includes(sp.pri) ? sp.pri : '',
    late: sp.late === '1', week: sp.week === '1', high: sp.high === '1',
    task: sp.task ? String(Number(sp.task) || '') : '',
    all: isAdmin && sp.all === '1',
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
  // מנהל מערכת: ברירת מחדל רק המשימות שלו; "כל הארגון", בחירת עובד או רשימה ספציפית מציגים הכל
  const orgWide = isAdmin && (f.all || !!f.who || (!!f.list && f.list !== 'none'));
  let where = taskScope(me, 't', 1, orgWide);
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
    q(`select tp.id, tp.name, tp.color, tp.owner_id, o.full_name as owner_name,
         coalesce((select json_agg(json_build_object('id', u.id, 'name', u.full_name) order by u.full_name) from topic_members m join users u on u.id = m.user_id where m.topic_id = tp.id), '[]') as members
       from topics tp left join users o on o.id = tp.owner_id where ${visibleTopicsSql(me)} order by tp.sort, tp.name`, [me.id]),
    canPick ? q(`select id, full_name from users where active and ($1 or id = any($2::int[])) order by full_name`, [isAdmin, [...team, me.id]]) : [],
  ]);
  const allUsers = await q(`select id, full_name from users where active order by full_name`);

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
    if (f.pri && t.priority !== f.pri) return false;
    return true;
  });
  const openIn = (pred) => all.filter((t) => t.status !== 'done' && pred(t)).length;
  const topicById = Object.fromEntries(topics.map((t) => [t.id, t]));
  const current = f.list === 'none' ? { name: 'ללא רשימה' } : topicById[f.list];
  const canManage = (tp) => tp?.id && (isAdmin || tp.owner_id === me.id);
  const mine = topics.filter((t) => t.owner_id === me.id || (!t.owner_id));
  const shared = topics.filter((t) => t.owner_id && t.owner_id !== me.id);
  const statusName = Object.fromEntries(STATUS_FILTERS);
  const active = [
    f.status !== 'active' && { k: 'status', l: `סטטוס: ${statusName[f.status]}`, o: { status: 'active' } },
    f.pri && { k: 'pri', l: `עדיפות: ${PRIORITY_LABEL[f.pri]}`, o: { pri: '' } },
    f.who && { k: 'who', l: `אחראי: ${users.find((u) => String(u.id) === f.who)?.full_name || ''}`, o: { who: '' } },
    f.late && { k: 'late', l: 'באיחור', o: { late: false } },
    f.week && { k: 'week', l: 'השבוע', o: { week: false } },
    f.high && { k: 'high', l: 'עדיפות גבוהה', o: { high: false } },
  ].filter(Boolean);
  const fCount = active.filter((a) => ['status', 'pri', 'who'].includes(a.k)).length;
  const clearAll = qs({ q: '', status: 'active', who: '', pri: '', late: false, week: false, high: false });

  const GROUPS = [
    ['late', 'באיחור', (t) => isLate(t)],
    ['today', 'היום', (t) => t.status !== 'done' && due(t) === today],
    ['week', 'השבוע', (t) => t.status !== 'done' && due(t) > today && due(t) <= weekEnd],
    ['later', 'בהמשך', (t) => t.status !== 'done' && due(t) > weekEnd],
    ['nodate', 'ללא תאריך יעד', (t) => t.status !== 'done' && !due(t)],
    ['done', 'הושלמו', (t) => t.status === 'done'],
  ];
  const pg = paginate(tasks, sp.page);
  const groups = GROUPS.map(([k, label, fn]) => ({ k, label, items: pg.items.filter(fn) })).filter((g) => g.items.length);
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
        {d && <span className={isLate(t) ? 'chip chip-danger' : ''}>{!isLate(t) && <Icon name="calendar" size={12} />}{fmtDue(d)}</span>}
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
          <div className="sub">{orgWide ? 'כל המשימות בארגון' : team.length ? 'המשימות שלך ושל הצוות שלך' : 'המשימות שלך'} · {tasks.length} מוצגות</div>
        </div>
        {isAdmin && (
          <nav className="tabs" aria-label="היקף משימות">
            <Link href={qs({ all: false, who: '' })} className={!f.all ? 'on' : ''}>המשימות שלי</Link>
            <Link href={qs({ all: true })} className={f.all ? 'on' : ''}>כל הארגון</Link>
          </nav>
        )}
      </div>

      <div className="tasks-layout">
        <nav className="card list-nav" aria-label="רשימות משימות">
          <Link href={qs({ list: '' })} className={!f.list ? 'on' : ''}><Icon name="tasks" size={15} />כל המשימות<span className="n">{openIn(() => true)}</span></Link>
          <h4>הרשימות שלי</h4>
          {mine.map((t) => (
            <Link key={t.id} href={qs({ list: String(t.id) })} className={f.list === String(t.id) ? 'on' : ''}>
              <span className={`dot dot-${t.color}`} />{t.name}{t.members.length > 0 && <Icon name="share" size={12} style={{ opacity: 0.6 }} />}<span className="n">{openIn((x) => x.topic_id === t.id)}</span>
            </Link>
          ))}
          {shared.length > 0 && <h4>משותפות איתי</h4>}
          {shared.map((t) => (
            <Link key={t.id} href={qs({ list: String(t.id) })} className={f.list === String(t.id) ? 'on' : ''} title={`של ${t.owner_name}`}>
              <span className={`dot dot-${t.color}`} />{t.name}<span className="n">{openIn((x) => x.topic_id === t.id)}</span>
            </Link>
          ))}
          <Link href={qs({ list: 'none' })} className={f.list === 'none' ? 'on' : ''}><span className="dot" style={{ opacity: 0.4 }} />ללא רשימה<span className="n">{openIn((x) => !x.topic_id)}</span></Link>
          {(
            <details style={{ marginTop: 8 }}>
              <summary className="sub" style={{ cursor: 'pointer', padding: '4px 10px', fontSize: 13 }}>+ רשימה חדשה</summary>
              <form action={createTopicAction} className="stack" style={{ padding: '6px 4px', gap: 6 }}>
                <input className="input" name="name" placeholder="שם הרשימה" required />
                <select className="input" name="color" defaultValue="neutral">{Object.entries(LIST_COLORS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                <Submit className="btn btn-sm">הוספה</Submit>
              </form>
            </details>
          )}
        </nav>

        <div style={{ minWidth: 0 }}>
          {canManage(current) || (current?.owner_id && current.members.some((m) => m.id === me.id)) ? (
            <div className="list-head">
              <span className={`dot dot-${current.color}`} /><b>{current.name}</b>
              <span className="sub" style={{ fontSize: 12.5 }}>{current.owner_name ? `בעלים: ${current.owner_name}` : 'רשימה ציבורית'}</span>
              <span className="avatars">{current.members.slice(0, 5).map((m) => <span key={m.id} className="avatar" title={m.name}>{initials(m.name)}</span>)}</span>
              <span style={{ marginInlineStart: 'auto' }} className="row">
                {canManage(current) ? (<>
                  <details className="hd-pop">
                    <summary className="btn btn-sm"><Icon name="share" size={14} />שיתוף{current.members.length > 0 && ` · ${current.members.length}`}</summary>
                    <div className="hd-pop-body">
                      <b style={{ fontSize: 14 }}>שיתוף הרשימה "{current.name}"</b>
                      <div className="sub" style={{ fontSize: 12.5, margin: '2px 0 8px' }}>משתמשים משותפים רואים ועורכים את כל המשימות ברשימה</div>
                      {current.members.length === 0 && <div className="sub" style={{ fontSize: 13 }}>הרשימה עדיין לא משותפת</div>}
                      {current.members.map((m) => (
                        <div key={m.id} className="check-item"><span className="avatar">{initials(m.name)}</span><span style={{ flex: 1 }}>{m.name}</span>
                          <form action={unshareTopicAction}><input type="hidden" name="id" value={current.id} /><input type="hidden" name="user_id" value={m.id} />
                            <Submit className="icon-btn" title="הסרת שיתוף" confirm={`להסיר את ${m.name} מהרשימה?`}><Icon name="x" size={13} /></Submit></form></div>
                      ))}
                      <form action={shareTopicAction} className="stack" style={{ gap: 6, marginTop: 8 }}>
                        <input type="hidden" name="id" value={current.id} />
                        <div className="share-pick">{allUsers.filter((u) => u.id !== current.owner_id && u.id !== me.id && !current.members.some((m) => m.id === u.id)).map((u) => (
                          <label key={u.id} className="check"><input type="checkbox" name="user_id" value={u.id} />{u.full_name}</label>))}</div>
                        <div className="spread"><label className="check"><input type="checkbox" name="notify" defaultChecked />שליחת התראה</label><Submit className="btn btn-sm btn-primary">שיתוף</Submit></div>
                      </form>
                    </div>
                  </details>
                  <details className="hd-pop">
                    <summary className="icon-btn" title="הגדרות רשימה"><Icon name="settings" size={15} /></summary>
                    <div className="hd-pop-body">
                      <form action={renameTopicAction} className="stack" style={{ gap: 6 }}>
                        <input type="hidden" name="id" value={current.id} />
                        <input className="input" name="name" defaultValue={current.name} required aria-label="שם הרשימה" />
                        <select className="input" name="color" defaultValue={current.color}>{Object.entries(LIST_COLORS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                        <Submit className="btn btn-sm">שמירה</Submit>
                      </form>
                      <form action={deleteTopicAction} style={{ marginTop: 8 }}><input type="hidden" name="id" value={current.id} />
                        <Submit className="btn btn-sm btn-danger" confirm={`למחוק את הרשימה "${current.name}"? המשימות יעברו ל"ללא רשימה"`}><Icon name="trash" size={13} />מחיקת הרשימה</Submit></form>
                    </div>
                  </details>
                </>) : (
                  <form action={unshareTopicAction}><input type="hidden" name="id" value={current.id} /><input type="hidden" name="user_id" value={me.id} />
                    <Submit className="btn btn-sm" confirm="לצאת מהרשימה המשותפת?">יציאה מהרשימה</Submit></form>
                )}
              </span>
            </div>
          ) : null}
          <div className="filter-bar">
            <SearchBox placeholder="חיפוש משימה…" />
            <details className="hd-pop">
              <summary className={`btn btn-sm ${fCount ? 'btn-on' : ''}`}><Icon name="filter" size={14} />סינון{fCount > 0 && <span className="hd-badge" style={{ position: 'static', marginInlineStart: 4 }}>{fCount}</span>}</summary>
              <div className="hd-pop-body stack" style={{ gap: 10 }}>
                <div className="sheet-title-row"><b>סינון</b><SheetClose label="✕" className="icon-btn sheet-x" /></div>
                <ParamSelect name="status" label="סטטוס" value={f.status} empty="active" options={STATUS_FILTERS} />
                <ParamSelect name="pri" label="עדיפות" value={f.pri} options={[['', 'כל העדיפויות'], ...Object.entries(PRIORITY_LABEL)]} />
                {canPick && <ParamSelect name="who" label="אחראי" value={f.who} options={[['', isAdmin && f.all ? 'כל העובדים' : team.length ? 'אני והצוות שלי' : 'המשימות שלי'], ...users.map((u) => [String(u.id), u.full_name])]} />}
                <div className="spread"><span className="sub" style={{ fontSize: 12.5 }}>{tasks.length} תוצאות</span>{active.length > 0 && <Link href={clearAll} className="sub" style={{ color: 'var(--primary)', fontSize: 13 }}>נקה הכל</Link>}</div>
                <span className="sheet-done"><SheetClose label="הצגת תוצאות" /></span>
              </div>
            </details>
            <div className="qchips">
              <Link href={qs({ late: !f.late })} className={`qchip ${f.late ? 'on danger' : ''}`} aria-pressed={f.late}>באיחור{lateCount > 0 && ` · ${lateCount}`}</Link>
              <Link href={qs({ week: !f.week })} className={`qchip ${f.week ? 'on' : ''}`} aria-pressed={f.week}>השבוע</Link>
              <Link href={qs({ high: !f.high })} className={`qchip ${f.high ? 'on' : ''}`} aria-pressed={f.high}>עדיפות גבוהה</Link>
            </div>
            <span style={{ flex: 1 }} />
            <nav className="tabs" aria-label="תצוגה">
              <Link href={qs({ view: 'list' })} className={f.view === 'list' ? 'on' : ''}><Icon name="list" size={14} />רשימה</Link>
              <Link href={qs({ view: 'kanban' })} className={f.view === 'kanban' ? 'on' : ''}><Icon name="kanban" size={14} />לוח</Link>
            </nav>
          </div>
          {active.length > 0 && (
            <div className="active-chips">
              {active.map((a) => <Link key={a.k} href={qs(a.o)} className="achip">{a.l}<Icon name="x" size={11} /></Link>)}
              <Link href={clearAll} className="sub" style={{ color: 'var(--primary)', fontSize: 12.5 }}>נקה הכל</Link>
            </div>
          )}

          <form action={createTaskAction} className="quick-add">
            <input type="hidden" name="back" value={listUrl} />
            {topicById[f.list] && <input type="hidden" name="topic_id" value={f.list} />}
            {f.who && <input type="hidden" name="assignee_id" value={f.who} />}
            <Icon name="plus" size={20} />
            <input name="title" required placeholder="משימה חדשה…" aria-label="כותרת משימה חדשה" />
            <Submit className="btn btn-primary">הוספה</Submit>
          </form>

          {f.view === 'list' ? (
            tasks.length === 0 ? <div className="card empty">אין משימות להצגה</div> : (
              <div className="card task-groups">
                {groups.map((g) => (
                  <div key={g.k} className="tg">
                    <div className={`tg-h ${g.k}`}><b>{g.label}</b><span className="sub">{g.items.length}</span></div>
                    {g.items.map((t) => (
                      <div key={t.id} className="task-row">
                        <DoneCircle t={t} />
                        <Link href={qs({ task: String(t.id) })} scroll={false}>
                          <span style={{ minWidth: 0 }}>
                            <span style={{ fontWeight: 600, textDecoration: t.status === 'done' ? 'line-through' : 'none', color: t.status === 'done' ? 'var(--muted-fg)' : undefined }}>{t.title}</span>
                            <Meta t={t} />
                          </span>
                          <span className="row" style={{ gap: 6, flexShrink: 0 }}>
                            {['high', 'urgent'].includes(t.priority) && <span className={`chip ${PRIORITY_CHIP[t.priority]}`}>{PRIORITY_LABEL[t.priority]}</span>}
                            {t.status !== 'not_started' && t.status !== 'done' && <span className={`chip ${STATUS_CHIP[t.status]}`}>{STATUS_LABEL[t.status]}</span>}
                          </span>
                        </Link>
                      </div>
                    ))}
                  </div>
                ))}
                <Pager p={pg} path="/tasks" params={{ ...sp, task: "", new: "" }} unit="משימות" />
              </div>
            )
          ) : (
            <div className="kanban">
              <KanbanDnD formId="kanban-move" />
              <form id="kanban-move" action={setStatusAction} hidden><input name="id" defaultValue="" /><input name="status" defaultValue="" /><input type="hidden" name="back" value={here} /></form>
              {Object.entries(STATUS_LABEL).map(([s, label]) => {
                const colAll = tasks.filter((t) => t.status === s);
                const col = colAll.slice(0, 15);
                return (
                  <div key={s} className={`kcol ${s}`} data-status={s}>
                    <div className="spread"><b style={{ fontSize: 14 }}>{label}</b><span className="chip">{colAll.length}</span></div>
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
                    {colAll.length > col.length && <Link href={qs({ view: 'list', status: s })} className="sub" style={{ color: 'var(--primary)', textAlign: 'center', padding: 6 }}>ועוד {colAll.length - col.length} — להצגה ברשימה</Link>}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {f.task && <TaskPanel me={me} id={Number(f.task)} self={here} close={listUrl} isNew={sp.new === '1'} />}
    </>
  );
}
