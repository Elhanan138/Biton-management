import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { getVisibleTask } from '@/lib/tasks';
import { fmtDateTime, isoDate, fileSize, initials, STATUS_LABEL, STATUS_CHIP, PRIORITY_LABEL } from '@/lib/util';
import { updateTaskAction, deleteTaskAction, addCommentAction, deleteCommentAction, uploadAttachmentAction, deleteAttachmentAction, checklistAction } from '@/app/actions/tasks';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import MentionBox from '@/components/MentionBox';

function renderBody(body, names) {
  if (!names.length) return body;
  const esc = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(@(?:${esc.join('|')}))`, 'g');
  return body.split(re).map((part, i) => (part.startsWith('@') && names.includes(part.slice(1)) ? <span key={i} className="mention">{part}</span> : part));
}

export default async function TaskPage({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  const me = await requireUser();
  const t = await getVisibleTask(me, Number(id));
  if (!t) notFound();
  const isAdmin = me.role === 'admin';
  const canEditAll = isAdmin || t.created_by === me.id;
  const [comments, files, topics, users] = await Promise.all([
    q(`select c.*, u.full_name from task_comments c left join users u on u.id = c.user_id where c.task_id = $1 order by c.created_at`, [t.id]),
    q(`select id, name, size, mime, uploaded_by, created_at from task_attachments where task_id = $1 order by created_at`, [t.id]),
    q(`select id, name from topics order by sort, name`),
    q(`select id, full_name from users where active order by full_name`),
  ]);
  const checklist = Array.isArray(t.checklist) ? t.checklist : [];
  const doneCount = checklist.filter((i) => i.done).length;
  const names = users.map((u) => u.full_name).sort((a, b) => b.length - a.length);
  const mentionUsers = users.filter((u) => u.id !== me.id).map((u) => ({ id: u.id, name: u.full_name, initials: initials(u.full_name) }));

  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div>
          <Link href={t.topic_id ? `/tasks?list=${t.topic_id}` : '/tasks'} className="sub row" style={{ gap: 4 }}><Icon name="arrowR" size={14} />משימות{t.topic_name ? ` · ${t.topic_name}` : ''}</Link>
          <h1 style={{ marginTop: 4 }}>{t.title}</h1>
          <div className="sub row" style={{ gap: 8 }}><span className={`chip ${STATUS_CHIP[t.status]}`}>{STATUS_LABEL[t.status]}</span>נוצרה ע״י {t.creator_name || '—'} · {fmtDateTime(t.created_at)}{t.completed_at && ` · הושלמה ${fmtDateTime(t.completed_at)}`}</div>
        </div>
        {canEditAll && (
          <form action={deleteTaskAction}><input type="hidden" name="id" value={t.id} />
            <Submit className="btn btn-danger btn-sm" confirm="למחוק את המשימה?"><Icon name="trash" size={15} />מחיקה</Submit></form>
        )}
      </div>

      <div className="grid g2 collapse" style={{ alignItems: 'start' }}>
        <div className="stack">
          <form action={updateTaskAction} className="card">
            <input type="hidden" name="id" value={t.id} />
            <div className="form-grid">
              {canEditAll && <div className="field full"><label>כותרת</label><input className="input" name="title" defaultValue={t.title} required /></div>}
              <div className="field"><label>סטטוס</label>
                <select className="input" name="status" defaultValue={t.status}>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              {canEditAll ? (
                <>
                  <div className="field"><label>עדיפות</label>
                    <select className="input" name="priority" defaultValue={t.priority}>{Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                  <div className="field"><label>רשימה</label>
                    <select className="input" name="topic_id" defaultValue={t.topic_id || ''}><option value="">ללא רשימה</option>{topics.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
                  {isAdmin ? (
                    <div className="field"><label>אחראי</label>
                      <select className="input" name="assignee_id" defaultValue={t.assignee_id || ''}><option value="">ללא</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></div>
                  ) : <div className="field"><label>אחראי</label><div className="input" style={{ background: 'var(--muted)' }}>{t.assignee_name || '—'}</div></div>}
                  <div className="field"><label>תאריך יעד</label><input className="input" type="date" name="due_date" defaultValue={t.due_date ? isoDate(t.due_date) : ''} /></div>
                  <div className="field full"><label>תיאור</label><textarea className="input" name="description" defaultValue={t.description || ''} /></div>
                </>
              ) : (
                <>
                  <div className="field"><label>עדיפות</label><div className="input" style={{ background: 'var(--muted)' }}>{PRIORITY_LABEL[t.priority]}</div></div>
                  <div className="field"><label>תאריך יעד</label><div className="input" style={{ background: 'var(--muted)' }}>{t.due_date ? isoDate(t.due_date).split('-').reverse().join('/') : '—'}</div></div>
                  <div className="field full"><label>אחראי</label><div className="input" style={{ background: 'var(--muted)' }}>{t.assignee_name || '—'}</div></div>
                  {t.description && <div className="field full"><label>תיאור</label><div style={{ whiteSpace: 'pre-wrap' }}>{t.description}</div></div>}
                </>
              )}
            </div>
            <div style={{ marginTop: 12 }}><Submit>שמירה</Submit></div>
          </form>

          <div className="card">
            <div className="card-title"><h3>צ׳קליסט</h3>{checklist.length > 0 && <span className="chip">{doneCount}/{checklist.length}</span>}</div>
            {checklist.length > 0 && <div className="progress" style={{ marginBottom: 8 }}><span style={{ width: `${Math.round((doneCount / checklist.length) * 100)}%` }} /></div>}
            {checklist.map((i) => (
              <div key={i.id} className="task-row" style={{ padding: '6px 0' }}>
                <form action={checklistAction}><input type="hidden" name="task_id" value={t.id} /><input type="hidden" name="op" value="toggle" /><input type="hidden" name="item" value={i.id} />
                  <button className={`circle ${i.done ? 'done' : ''}`} aria-label={i.done ? 'בטל סימון' : 'סמן כבוצע'}>{i.done && <Icon name="check" size={12} />}</button></form>
                <span style={{ flex: 1, textDecoration: i.done ? 'line-through' : 'none', color: i.done ? 'var(--muted-fg)' : undefined }}>{i.text}</span>
                <form action={checklistAction}><input type="hidden" name="task_id" value={t.id} /><input type="hidden" name="op" value="remove" /><input type="hidden" name="item" value={i.id} />
                  <Submit className="icon-btn" title="מחיקת פריט"><Icon name="x" size={14} /></Submit></form>
              </div>
            ))}
            <form action={checklistAction} className="row" style={{ marginTop: 8 }}>
              <input type="hidden" name="task_id" value={t.id} /><input type="hidden" name="op" value="add" />
              <input className="input" name="text" placeholder="פריט חדש..." required style={{ flex: 1 }} />
              <Submit className="btn btn-sm"><Icon name="plus" size={14} />הוספה</Submit>
            </form>
          </div>

          <div className="card">
            <div className="card-title"><h3>קבצים מצורפים</h3></div>
            {files.length === 0 && <div className="sub" style={{ marginBottom: 10 }}>אין קבצים</div>}
            {files.map((f) => (
              <div key={f.id} className="list-row">
                <a href={`/api/files/task/${f.id}`} className="row" style={{ gap: 6 }}><Icon name="file" />{f.name}<span className="sub">· {fileSize(f.size)}</span></a>
                {(isAdmin || f.uploaded_by === me.id) && (
                  <form action={deleteAttachmentAction}><input type="hidden" name="id" value={f.id} />
                    <Submit className="icon-btn" confirm="למחוק את הקובץ?" title="מחיקה"><Icon name="trash" size={15} /></Submit></form>
                )}
              </div>
            ))}
            <form action={uploadAttachmentAction} className="row" style={{ marginTop: 10 }}>
              <input type="hidden" name="task_id" value={t.id} />
              <input type="file" name="file" required style={{ flex: 1, minWidth: 0, fontSize: 13 }} />
              <Submit className="btn btn-sm"><Icon name="upload" size={15} />העלאה</Submit>
            </form>
            <div className="sub" style={{ fontSize: 12, marginTop: 6 }}>עד 4MB לקובץ</div>
          </div>
        </div>

        <div className="card">
          <div className="card-title"><h3>תגובות <span className="chip">{comments.length}</span></h3></div>
          {comments.length === 0 && <div className="empty" style={{ padding: 12 }}>עוד אין תגובות</div>}
          {comments.map((c) => (
            <div key={c.id} className="list-row" style={{ alignItems: 'flex-start' }}>
              <span className="row" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                <span className="avatar">{initials(c.full_name || '?')}</span>
                <span>
                  <span style={{ fontWeight: 500 }}>{c.full_name}</span> <span className="sub" style={{ fontSize: 12 }}>{fmtDateTime(c.created_at)}</span>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{renderBody(c.body, names)}</div>
                </span>
              </span>
              {(isAdmin || c.user_id === me.id) && (
                <form action={deleteCommentAction}><input type="hidden" name="id" value={c.id} />
                  <Submit className="icon-btn" confirm="למחוק את התגובה?" title="מחיקת תגובה"><Icon name="x" size={14} /></Submit></form>
              )}
            </div>
          ))}
          <form action={addCommentAction} className="row" style={{ alignItems: 'flex-end', marginTop: 12, flexWrap: 'nowrap' }}>
            <input type="hidden" name="task_id" value={t.id} />
            <MentionBox users={mentionUsers} />
            <Submit className="btn btn-primary" title="שליחה"><Icon name="send" size={16} /></Submit>
          </form>
          <div className="sub" style={{ fontSize: 12, marginTop: 6 }}>מי שמתויג מקבל התראה ורואה את המשימה</div>
        </div>
      </div>
    </>
  );
}
