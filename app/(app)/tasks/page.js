import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { taskScope } from '@/lib/tasks';
import { fmtPlainDate, isoDate, todayIso, STATUS_LABEL, PRIORITY_LABEL, initials } from '@/lib/util';
import { createTaskAction, createTopicAction, deleteTopicAction } from '@/app/actions/tasks';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';

const statusChip = { todo: '', in_progress: 'chip-info', done: 'chip-success' };
const prioChip = { low: '', medium: 'chip-warning', high: 'chip-danger' };

export default async function TasksPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const isAdmin = me.role === 'admin';
  const view = ['open', 'done', 'all'].includes(sp.view) ? sp.view : 'open';
  const who = isAdmin && sp.who ? Number(sp.who) : null;
  const params = [me.id];
  let where = taskScope(me);
  if (view === 'open') where += ` and t.status <> 'done'`;
  if (view === 'done') where += ` and t.status = 'done'`;
  if (who) { params.push(who); where += ` and t.assignee_id = $${params.length}`; }
  const tasks = await q(
    `select t.*, tp.name as topic_name, tp.sort as topic_sort, a.full_name as assignee_name,
       (select count(*)::int from task_comments c where c.task_id = t.id) as comments,
       (select count(*)::int from task_attachments f where f.task_id = t.id) as files
     from tasks t left join topics tp on tp.id = t.topic_id left join users a on a.id = t.assignee_id
     where ${where}
     order by tp.sort nulls last, tp.name, (t.status = 'done'), t.due_date nulls last, t.id desc limit 500`,
    params
  );
  const topics = await q(`select id, name from topics order by sort, name`);
  const users = isAdmin ? await q(`select id, full_name from users where active order by full_name`) : [];
  const groups = new Map();
  for (const t of tasks) {
    const k = t.topic_name || 'ללא נושא';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const today = todayIso();
  const qs = (o) => { const p = new URLSearchParams({ view, ...(who ? { who } : {}), ...o }); return `/tasks?${p}`; };

  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div><h1>משימות</h1><div className="sub">{isAdmin ? 'כל המשימות בארגון, לפי נושאים' : 'המשימות שלך, לפי נושאים'}</div></div>
        <details className="inline" style={{ position: 'relative' }}>
          <summary className="btn btn-primary"><Icon name="plus" size={16} />משימה חדשה</summary>
          <form action={createTaskAction} className="card" style={{ marginTop: 8, width: 'min(520px, 92vw)', position: 'absolute', insetInlineEnd: 0, top: '100%', zIndex: 15 }}>
            <div className="form-grid">
              <div className="field full"><label>כותרת</label><input className="input" name="title" required /></div>
              <div className="field"><label>נושא</label>
                <select className="input" name="topic_id" defaultValue=""><option value="">ללא נושא</option>{topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
              {isAdmin && <div className="field"><label>אחראי</label>
                <select className="input" name="assignee_id" defaultValue=""><option value="">ללא</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></div>}
              <div className="field"><label>תאריך יעד</label><input className="input" type="date" name="due_date" /></div>
              <div className="field"><label>עדיפות</label>
                <select className="input" name="priority" defaultValue="medium">{Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <div className="field full"><label>תיאור</label><textarea className="input" name="description" /></div>
            </div>
            <div style={{ marginTop: 10 }}><Submit>יצירה</Submit></div>
          </form>
        </details>
      </div>

      <div className="spread" style={{ marginBottom: 14, flexWrap: 'wrap' }}>
        <div className="row" style={{ gap: 6 }}>
          {[['open', 'פתוחות'], ['done', 'הושלמו'], ['all', 'הכל']].map(([k, l]) => (
            <Link key={k} href={qs({ view: k })} className={`chip ${view === k ? 'chip-primary' : ''}`} style={{ padding: '4px 12px' }}>{l}</Link>
          ))}
        </div>
        {isAdmin && (
          <form className="row" style={{ gap: 6 }}>
            <input type="hidden" name="view" value={view} />
            <select className="input" name="who" defaultValue={who || ''} style={{ width: 160 }}><option value="">כל העובדים</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select>
            <button className="btn btn-sm">סינון</button>
          </form>
        )}
      </div>

      {tasks.length === 0 && <div className="card empty">אין משימות להצגה</div>}
      {[...groups.entries()].map(([topic, list]) => (
        <div className="card" key={topic}>
          <div className="card-title"><h2>{topic} <span className="chip">{list.length}</span></h2></div>
          {list.map((t) => {
            const d = t.due_date ? isoDate(t.due_date) : null;
            const late = d && d < today && t.status !== 'done';
            return (
              <Link key={t.id} href={`/tasks/${t.id}`} className="list-row">
                <span style={{ minWidth: 0 }}>
                  <span style={{ fontWeight: 500, textDecoration: t.status === 'done' ? 'line-through' : 'none', color: t.status === 'done' ? 'var(--muted-fg)' : undefined }}>{t.title}</span>
                  <span className="row sub" style={{ gap: 8, fontSize: 12.5, marginTop: 2 }}>
                    {t.assignee_name && <span className="row" style={{ gap: 4 }}><span className="avatar" style={{ width: 18, height: 18, fontSize: 9 }}>{initials(t.assignee_name)}</span>{t.assignee_name}</span>}
                    {t.comments > 0 && <span>{t.comments} תגובות</span>}
                    {t.files > 0 && <span className="row" style={{ gap: 2 }}><Icon name="clip" size={12} />{t.files}</span>}
                  </span>
                </span>
                <span className="row" style={{ gap: 6, flexShrink: 0 }}>
                  {t.priority === 'high' && <span className={`chip ${prioChip.high}`}>{PRIORITY_LABEL.high}</span>}
                  {d && <span className={`chip ${late ? 'chip-danger' : ''}`}>{late ? 'באיחור · ' : ''}{fmtPlainDate(d)}</span>}
                  <span className={`chip ${statusChip[t.status]}`}>{STATUS_LABEL[t.status]}</span>
                </span>
              </Link>
            );
          })}
        </div>
      ))}

      {isAdmin && (
        <div className="card">
          <div className="card-title"><h2>ניהול נושאים</h2></div>
          <div className="row" style={{ marginBottom: 12 }}>
            {topics.map((t) => (
              <form key={t.id} action={deleteTopicAction} className="chip" style={{ paddingInlineEnd: 4 }}>
                {t.name}<input type="hidden" name="id" value={t.id} />
                <Submit className="icon-btn" confirm={`למחוק את הנושא "${t.name}"?`} title="מחיקת נושא"><Icon name="x" size={13} /></Submit>
              </form>
            ))}
            {topics.length === 0 && <span className="sub">עוד אין נושאים</span>}
          </div>
          <form action={createTopicAction} className="row">
            <input className="input" name="name" placeholder="שם נושא חדש" required style={{ maxWidth: 260 }} />
            <Submit className="btn">הוספה</Submit>
          </form>
        </div>
      )}
    </>
  );
}
