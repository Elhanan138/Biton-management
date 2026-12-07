import Link from 'next/link';
import { q } from '@/lib/db';
import { getVisibleTask } from '@/lib/tasks';
import { fmtDateTime, isoDate, fileSize, initials, STATUS_LABEL, STATUS_CHIP, PRIORITY_LABEL } from '@/lib/util';
import { updateTaskAction, deleteTaskAction, addCommentAction, deleteCommentAction, uploadAttachmentAction, deleteAttachmentAction, checklistAction, setStatusAction } from '@/app/actions/tasks';
import Submit from './Submit';
import Icon from './Icon';
import MentionBox from './MentionBox';
import AutoSelect from './AutoSelect';
import NotifyPreview from './NotifyPreview';
import { AutoInput, AutoTextarea, EscClose } from './Auto';

function renderBody(body, names) {
  if (!names.length) return body;
  const esc = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(@(?:${esc.join('|')}))`, 'g');
  return body.split(re).map((part, i) => (part.startsWith('@') && names.includes(part.slice(1)) ? <span key={i} className="mention">{part}</span> : part));
}

// חלון משימה נפתח (בסגנון Blossom PM): שמירה אוטומטית, צ׳קליסט, קבצים ותגובות
export default async function TaskPanel({ me, id, self, close }) {
  const t = await getVisibleTask(me, id);
  if (!t) {
    return (
      <div className="sheet-wrap"><Link href={close} scroll={false} className="sheet-back" aria-label="סגירה" />
        <aside className="sheet"><div className="empty">המשימה לא נמצאה או שאין לך הרשאה לראות אותה</div><Link href={close} scroll={false} className="btn">סגירה</Link></aside></div>
    );
  }
  const isAdmin = me.role === 'admin';
  const canEditAll = isAdmin || t.created_by === me.id;
  const [comments, files, topics, users] = await Promise.all([
    q(`select c.*, u.full_name from task_comments c left join users u on u.id = c.user_id where c.task_id = $1 order by c.created_at`, [t.id]),
    q(`select id, name, size, uploaded_by, created_at from task_attachments where task_id = $1 order by created_at`, [t.id]),
    q(`select id, name, color from topics order by sort, name`),
    q(`select id, full_name from users where active order by full_name`),
  ]);
  const names = users.map((u) => u.full_name).sort((a, b) => b.length - a.length);
  const mentionUsers = users.filter((u) => u.id !== me.id).map((u) => ({ id: u.id, name: u.full_name, initials: initials(u.full_name) }));
  const checklist = Array.isArray(t.checklist) ? t.checklist : [];
  const doneCount = checklist.filter((i) => i.done).length;
  const isDone = t.status === 'done';
  const H = () => <input type="hidden" name="back" value={self} />;
  const ro = { background: 'var(--muted)' };

  return (
    <div className="sheet-wrap">
      <EscClose href={close} />
      <Link href={close} scroll={false} className="sheet-back" aria-label="סגירת המשימה" />
      <aside className="sheet" role="dialog" aria-label={`משימה: ${t.title}`}>
        <div className="sheet-head">
          <form action={setStatusAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="toggle" /><H />
            <button className={`circle ${isDone ? 'done' : ''}`} style={{ width: 24, height: 24 }} title={isDone ? 'סמן כלא הושלמה' : 'סמן כהושלמה'} aria-label={isDone ? 'סמן כלא הושלמה' : 'סמן כהושלמה'}>{isDone && <Icon name="check" size={14} />}</button>
          </form>
          <span className={`chip ${STATUS_CHIP[t.status]}`}>{STATUS_LABEL[t.status]}</span>
          <span className="sub" style={{ fontSize: 12 }}>שמירה אוטומטית</span>
          <span style={{ marginInlineStart: 'auto' }} className="row">
            {canEditAll && <form action={deleteTaskAction}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={close} />
              <Submit className="icon-btn" confirm="למחוק את המשימה?" title="מחיקת משימה"><Icon name="trash" size={16} /></Submit></form>}
            <Link href={close} scroll={false} className="icon-btn" aria-label="סגירה"><Icon name="x" size={18} /></Link>
          </span>
        </div>

        <form action={updateTaskAction} className="stack" style={{ gap: 12 }}>
          <input type="hidden" name="id" value={t.id} /><H />
          {canEditAll
            ? <AutoInput className="sheet-title" name="title" defaultValue={t.title} required aria-label="כותרת המשימה" placeholder="כותרת המשימה" />
            : <h2 className="sheet-title" style={{ border: 'none' }}>{t.title}</h2>}
          <div className="sheet-props">
            <label>סטטוס</label>
            <AutoSelect className="input" name="status" defaultValue={t.status}>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</AutoSelect>
            <label>עדיפות</label>
            {canEditAll ? <AutoSelect className="input" name="priority" defaultValue={t.priority}>{Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</AutoSelect>
              : <div className="input" style={ro}>{PRIORITY_LABEL[t.priority]}</div>}
            <label>אחראי</label>
            {isAdmin ? <AutoSelect className="input" name="assignee_id" defaultValue={t.assignee_id || ''}><option value="">ללא אחראי</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</AutoSelect>
              : <div className="input" style={ro}>{t.assignee_name || '—'}</div>}
            <label>תאריך יעד</label>
            {canEditAll ? <AutoInput className="input" type="date" name="due_date" defaultValue={t.due_date ? isoDate(t.due_date) : ''} />
              : <div className="input" style={ro}>{t.due_date ? isoDate(t.due_date).split('-').reverse().join('/') : '—'}</div>}
            <label>ברשימה</label>
            {canEditAll ? <AutoSelect className="input" name="topic_id" defaultValue={t.topic_id || ''}><option value="">ללא רשימה</option>{topics.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</AutoSelect>
              : <div className="input" style={ro}>{t.topic_name || '—'}</div>}
          </div>
          {canEditAll
            ? <AutoTextarea className="input" name="description" defaultValue={t.description || ''} placeholder="תיאור, הערות, קישורים…" rows={3} />
            : t.description && <div style={{ whiteSpace: 'pre-wrap' }}>{t.description}</div>}
          {isAdmin && <div className="sub row" style={{ fontSize: 12, gap: 4 }}><NotifyPreview label="תצוגה מקדימה: התראת שיוך לאחראי" title={`משימה הוקצתה לך: ${t.title}`} body={`ע״י ${me.full_name}`} link={`/tasks/${t.id}`} recipients="{assignee_id}" />האחראי מקבל התראה ומייל כשהמשימה משויכת אליו</div>}
        </form>

        <section className="sheet-sec">
          <div className="spread"><h3><Icon name="checklist" size={15} /> צ׳קליסט</h3>{checklist.length > 0 && <span className="chip">{doneCount}/{checklist.length}</span>}</div>
          {checklist.length > 0 && <div className="progress" style={{ margin: '8px 0' }}><span style={{ width: `${Math.round((doneCount / checklist.length) * 100)}%` }} /></div>}
          {checklist.map((i) => (
            <div key={i.id} className="check-item">
              <form action={checklistAction}><input type="hidden" name="task_id" value={t.id} /><input type="hidden" name="op" value="toggle" /><input type="hidden" name="item" value={i.id} /><H />
                <button className={`circle ${i.done ? 'done' : ''}`} style={{ width: 18, height: 18 }} aria-label={i.done ? 'בטל סימון' : 'סמן כבוצע'}>{i.done && <Icon name="check" size={11} />}</button></form>
              <span style={{ flex: 1, textDecoration: i.done ? 'line-through' : 'none', color: i.done ? 'var(--muted-fg)' : undefined }}>{i.text}</span>
              <form action={checklistAction} className="hover-show"><input type="hidden" name="task_id" value={t.id} /><input type="hidden" name="op" value="remove" /><input type="hidden" name="item" value={i.id} /><H />
                <Submit className="icon-btn" title="מחיקת פריט"><Icon name="x" size={13} /></Submit></form>
            </div>
          ))}
          <form action={checklistAction} className="row" style={{ marginTop: 6, flexWrap: 'nowrap' }}>
            <input type="hidden" name="task_id" value={t.id} /><input type="hidden" name="op" value="add" /><H />
            <input className="input" name="text" placeholder="+ הוספת פריט" required style={{ flex: 1 }} />
            <Submit className="btn btn-sm">הוספה</Submit>
          </form>
        </section>

        <section className="sheet-sec">
          <h3><Icon name="clip" size={15} /> קבצים מצורפים</h3>
          {files.map((f) => (
            <div key={f.id} className="check-item">
              <a href={`/api/files/task/${f.id}`} className="row" style={{ gap: 6, flex: 1, minWidth: 0 }}><Icon name="file" size={15} />{f.name}<span className="sub">· {fileSize(f.size)}</span></a>
              {(isAdmin || f.uploaded_by === me.id) && <form action={deleteAttachmentAction}><input type="hidden" name="id" value={f.id} /><H />
                <Submit className="icon-btn" confirm="למחוק את הקובץ?" title="מחיקה"><Icon name="trash" size={14} /></Submit></form>}
            </div>
          ))}
          <form action={uploadAttachmentAction} className="row" style={{ marginTop: 6, flexWrap: 'nowrap' }}>
            <input type="hidden" name="task_id" value={t.id} /><H />
            <input type="file" name="file" required style={{ flex: 1, minWidth: 0, fontSize: 13 }} />
            <Submit className="btn btn-sm"><Icon name="upload" size={14} />העלאה</Submit>
          </form>
        </section>

        <section className="sheet-sec">
          <h3>תגובות <span className="chip">{comments.length}</span></h3>
          <div className="chat">
            {comments.length === 0 && <div className="sub" style={{ fontSize: 13, padding: '8px 0' }}>עוד אין תגובות — אפשר לכתוב ולתייג עם @</div>}
            {comments.map((c) => {
              const mine = c.user_id === me.id;
              return (
                <div key={c.id} className={`msg ${mine ? 'mine' : ''}`}>
                  {!mine && <span className="avatar" style={{ width: 26, height: 26, fontSize: 11 }}>{initials(c.full_name || '?')}</span>}
                  <div className="bubble">
                    <div className="sub" style={{ fontSize: 11.5 }}>{mine ? 'את/ה' : c.full_name} · {fmtDateTime(c.created_at)}</div>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{renderBody(c.body, names)}</div>
                  </div>
                  {(isAdmin || mine) && <form action={deleteCommentAction} className="hover-show"><input type="hidden" name="id" value={c.id} /><H />
                    <Submit className="icon-btn" confirm="למחוק את התגובה?" title="מחיקת תגובה"><Icon name="trash" size={13} /></Submit></form>}
                </div>
              );
            })}
          </div>
          <form action={addCommentAction} className="row" style={{ alignItems: 'flex-end', marginTop: 10, flexWrap: 'nowrap', gap: 4 }}>
            <input type="hidden" name="task_id" value={t.id} /><H />
            <MentionBox users={mentionUsers} placeholder="כתוב תגובה... השתמש ב-@ לתיוג איש צוות" />
            <NotifyPreview label="תצוגה מקדימה: התראת תיוג" title={`${me.full_name} תייג אותך: ${t.title}`} body="{body}" link={`/tasks/${t.id}`} recipients="מי שמתויג ב-@ (ובלי מייל: האחראי והיוצר)" />
            <Submit className="btn btn-primary" title="שליחה"><Icon name="send" size={16} /></Submit>
          </form>
        </section>

        <div className="sub" style={{ fontSize: 12, marginTop: 14 }}>נוצרה ע״י {t.creator_name || '—'} · {fmtDateTime(t.created_at)}{t.completed_at && ` · הושלמה ${fmtDateTime(t.completed_at)}`}</div>
      </aside>
    </div>
  );
}
