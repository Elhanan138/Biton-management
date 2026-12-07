'use server';
import { revalidatePath } from 'next/cache';
import { q, one } from '@/lib/db';
import { requireUser, requireAdmin } from '@/lib/auth';
import { audit, notify, back, str, intOrNull, readUpload } from '@/lib/server';
import { getVisibleTask, subordinateIds, canUseTopic } from '@/lib/tasks';
import { STATUS_LABEL, fromLocalInput } from '@/lib/util';

const STATUSES = ['not_started', 'in_progress', 'stuck', 'done'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const COLORS = ['neutral', 'primary', 'info', 'warning', 'destructive'];
const DONE_SQL = `completed_at = case when status = 'done' then coalesce(completed_at, now()) else null end`;
const backTo = (fd, fallback) => { const b = String(fd.get('back') || ''); return (b === '/' || b.startsWith('/?') || b.startsWith('/tasks')) && !b.startsWith('//') ? b : fallback; };

async function notifyStatus(me, t, status) {
  const others = [t.assignee_id, t.created_by].filter((x) => x && x !== me.id);
  await notify(others, { title: `${t.title} — ${STATUS_LABEL[status]}`, body: `${me.full_name} עדכן את הסטטוס`, link: `/tasks/${t.id}`, email: false });
}

// שינוי סטטוס מהיר (עיגול השלמה ברשימה / העברה בקנבן)
export async function setStatusAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('id'));
  const t = await getVisibleTask(me, id);
  if (!t) back('/tasks', { err: 'משימה לא נמצאה' });
  const status = fd.get('status') === 'toggle' ? (t.status === 'done' ? 'in_progress' : 'done') : fd.get('status');
  if (STATUSES.includes(status) && status !== t.status) {
    await q(`update tasks set status = $1, updated_at = now() where id = $2`, [status, id]);
    await q(`update tasks set ${DONE_SQL} where id = $1`, [id]);
    await audit(me.id, 'update', 'task', id, { status: t.status }, { status });
    await notifyStatus(me, t, status);
  }
  revalidatePath('/', 'layout');
  back(backTo(fd, `/tasks?task=${id}`), { msg: status === 'done' ? 'המשימה הושלמה ✓' : `הסטטוס עודכן: ${STATUS_LABEL[status] || ''}` });
}

// צ'קליסט: הוספה / סימון / מחיקה של פריט
export async function checklistAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('task_id'));
  const t = await getVisibleTask(me, id);
  if (!t) back('/tasks', { err: 'משימה לא נמצאה' });
  let items = Array.isArray(t.checklist) ? t.checklist : [];
  const op = fd.get('op');
  const iid = String(fd.get('item') || '');
  if (op === 'add') {
    const text = str(fd, 'text', 300);
    if (text && items.length < 100) items = [...items, { id: crypto.randomUUID(), text, done: false }];
  } else if (op === 'toggle') items = items.map((i) => (i.id === iid ? { ...i, done: !i.done } : i));
  else if (op === 'remove') items = items.filter((i) => i.id !== iid);
  await q(`update tasks set checklist = $1::jsonb, updated_at = now() where id = $2`, [JSON.stringify(items), id]);
  revalidatePath('/tasks', 'layout');
  back(backTo(fd, `/tasks?task=${id}`), { msg: 'הצ׳קליסט עודכן' });
}
const dateOrNull = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null);

export async function createTaskAction(fd) {
  const me = await requireUser();
  const isAdmin = me.role === 'admin';
  const blank = fd.get('blank') === '1';
  const title = str(fd, 'title', 200) || (blank ? 'משימה חדשה' : '');
  if (!title) back('/tasks', { err: 'חסרה כותרת למשימה' });
  let assignee = intOrNull(fd.get('assignee_id'));
  if (!isAdmin) { const team = await subordinateIds(me.id); if (!assignee || !team.includes(assignee)) assignee = me.id; }
  if (assignee) {
    const ok = await one(`select id from users where id = $1 and active`, [assignee]);
    if (!ok) assignee = null;
  }
  let topic = intOrNull(fd.get('topic_id'));
  if (!(await canUseTopic(me, topic))) topic = null;
  const priority = PRIORITIES.includes(fd.get('priority')) ? fd.get('priority') : 'medium';
  const t = await one(
    `insert into tasks (title, description, topic_id, assignee_id, due_date, priority, created_by)
     values ($1,$2,$3,$4,$5,$6,$7) returning *`,
    [title, str(fd, 'description', 5000) || null, topic, assignee, dateOrNull(str(fd, 'due_date')), priority, me.id]
  );
  await audit(me.id, 'create', 'task', t.id, null, { title, assignee_id: assignee, topic_id: topic });
  if (assignee && assignee !== me.id) {
    await notify([assignee], { title: `משימה חדשה: ${title}`, body: `הוקצתה לך ע״י ${me.full_name}`, link: `/tasks/${t.id}` });
  }
  revalidatePath('/', 'layout');
  const u = new URL(backTo(fd, '/tasks'), 'http://x'); u.searchParams.set('task', t.id); if (blank) u.searchParams.set('new', '1');
  back(u.pathname + u.search, { msg: 'המשימה נוצרה' });
}

export async function updateTaskAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('id'));
  const t = await getVisibleTask(me, id);
  if (!t) back('/tasks', { err: 'משימה לא נמצאה' });
  const isAdmin = me.role === 'admin';
  const canEditAll = isAdmin || (t.created_by === me.id || t.list_member);
  const status = STATUSES.includes(fd.get('status')) ? fd.get('status') : t.status;
  let next = { status };
  if (canEditAll) {
    let assignee = t.assignee_id;
    if (fd.has('assignee_id')) {
      const want = intOrNull(fd.get('assignee_id'));
      if (isAdmin) assignee = want;
      else { const team = await subordinateIds(me.id); if (want === me.id || (want && team.includes(want))) assignee = want; }
    }
    next = {
      ...next,
      title: str(fd, 'title', 200) || t.title,
      description: str(fd, 'description', 5000) || null,
      topic_id: (await canUseTopic(me, intOrNull(fd.get('topic_id')))) ? intOrNull(fd.get('topic_id')) : t.topic_id,
      assignee_id: assignee,
      due_date: dateOrNull(str(fd, 'due_date')),
      priority: PRIORITIES.includes(fd.get('priority')) ? fd.get('priority') : t.priority,
    };
  }
  const before = { status: t.status, title: t.title, assignee_id: t.assignee_id, due_date: t.due_date, priority: t.priority, topic_id: t.topic_id };
  if (canEditAll) {
    await q(
      `update tasks set status=$1, title=$2, description=$3, topic_id=$4, assignee_id=$5, due_date=$6, priority=$7, updated_at=now() where id=$8`,
      [next.status, next.title, next.description, next.topic_id, next.assignee_id, next.due_date, next.priority, id]
    );
  } else {
    await q(`update tasks set status=$1, updated_at=now() where id=$2`, [status, id]);
  }
  await q(`update tasks set ${DONE_SQL} where id = $1`, [id]);
  await audit(me.id, 'update', 'task', id, before, next);
  if (canEditAll && next.assignee_id && next.assignee_id !== t.assignee_id && next.assignee_id !== me.id) {
    await notify([next.assignee_id], { title: `משימה הוקצתה לך: ${next.title}`, body: `ע״י ${me.full_name}`, link: `/tasks/${id}` });
  }
  if (status !== t.status) await notifyStatus(me, t, status);
  revalidatePath('/', 'layout');
  back(backTo(fd, `/tasks?task=${id}`), { msg: 'השינויים נשמרו' });
}

export async function deleteTaskAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('id'));
  const t = await getVisibleTask(me, id);
  if (!t || (me.role !== 'admin' && t.created_by !== me.id && !t.list_member)) back('/tasks', { err: 'אין הרשאה למחוק' });
  await q(`delete from tasks where id = $1`, [id]);
  await audit(me.id, 'delete', 'task', id, { title: t.title, assignee_id: t.assignee_id }, null);
  revalidatePath('/', 'layout');
  back(backTo(fd, '/tasks'), { msg: 'המשימה נמחקה' });
}

export async function addCommentAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('task_id'));
  const t = await getVisibleTask(me, id);
  if (!t) back('/tasks', { err: 'משימה לא נמצאה' });
  const body = str(fd, 'body', 4000);
  if (!body) back(backTo(fd, `/tasks?task=${id}`), { err: 'התגובה ריקה' });
  await q(`insert into task_comments (task_id, user_id, body) values ($1,$2,$3)`, [id, me.id, body]);
  // תיוג @שם — מוסיף את המתויג כצופה במשימה ושולח לו התראה
  const users = await q(`select id, full_name from users where active order by length(full_name) desc`);
  const mentioned = users.filter((u) => u.id !== me.id && body.includes('@' + u.full_name)).map((u) => u.id);
  for (const uid of mentioned) {
    await q(`insert into task_watchers (task_id, user_id) values ($1,$2) on conflict do nothing`, [id, uid]);
  }
  if (mentioned.length) {
    await notify(mentioned, { title: `${me.full_name} תייג אותך: ${t.title}`, body, link: `/tasks/${id}` });
  }
  const others = [t.assignee_id, t.created_by].filter((x) => x && x !== me.id && !mentioned.includes(x));
  await notify(others, { title: `תגובה חדשה: ${t.title}`, body: `${me.full_name}: ${body}`, link: `/tasks/${id}`, email: false });
  await audit(me.id, 'comment', 'task', id, null, { mentioned });
  revalidatePath(`/tasks/${id}`);
  back(backTo(fd, `/tasks?task=${id}`), { msg: 'התגובה נשלחה' });
}

export async function deleteCommentAction(fd) {
  const me = await requireUser();
  const cid = intOrNull(fd.get('id'));
  const c = await one(`select * from task_comments where id = $1`, [cid]);
  if (!c || (me.role !== 'admin' && c.user_id !== me.id)) back('/tasks', { err: 'אין הרשאה' });
  await q(`delete from task_comments where id = $1`, [cid]);
  await audit(me.id, 'delete_comment', 'task', c.task_id, { body: c.body }, null);
  back(backTo(fd, `/tasks?task=${c.task_id}`), { msg: 'התגובה נמחקה' });
}

export async function uploadAttachmentAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('task_id'));
  const t = await getVisibleTask(me, id);
  if (!t) back('/tasks', { err: 'משימה לא נמצאה' });
  const f = await readUpload(fd.get('file'));
  if (f.error) back(backTo(fd, `/tasks?task=${id}`), { err: f.error });
  const a = await one(
    `insert into task_attachments (task_id, name, mime, size, data, uploaded_by) values ($1,$2,$3,$4,$5,$6) returning id`,
    [id, f.name, f.mime, f.size, f.data, me.id]
  );
  await audit(me.id, 'attach', 'task', id, null, { file: f.name, attachment_id: a.id });
  back(backTo(fd, `/tasks?task=${id}`), { msg: 'הקובץ צורף' });
}

export async function deleteAttachmentAction(fd) {
  const me = await requireUser();
  const aid = intOrNull(fd.get('id'));
  const a = await one(`select id, task_id, name, uploaded_by from task_attachments where id = $1`, [aid]);
  if (!a) back('/tasks');
  const t = await getVisibleTask(me, a.task_id);
  if (!t || (me.role !== 'admin' && a.uploaded_by !== me.id)) back(backTo(fd, `/tasks?task=${a.task_id}`), { err: 'אין הרשאה' });
  await q(`delete from task_attachments where id = $1`, [aid]);
  await audit(me.id, 'delete_attachment', 'task', a.task_id, { file: a.name }, null);
  back(backTo(fd, `/tasks?task=${a.task_id}`), { msg: 'הקובץ נמחק' });
}

export async function createTopicAction(fd) {
  const me = await requireUser();
  const name = str(fd, 'name', 80);
  if (!name) back('/tasks', { err: 'חסר שם רשימה' });
  const color = COLORS.includes(fd.get('color')) ? fd.get('color') : 'neutral';
  const t = await one(`insert into topics (name, color, owner_id, sort) values ($1, $2, $3, (select coalesce(max(sort),0)+1 from topics)) returning id`, [name, color, me.id]);
  await audit(me.id, 'create', 'topic', t.id, null, { name, color });
  revalidatePath('/tasks');
  back(`/tasks?list=${t.id}`, { msg: 'הרשימה נוצרה' });
}

const ownTopic = async (me, id) => {
  const t = await one(`select * from topics where id = $1`, [id]);
  if (!t || !(me.role === 'admin' || t.owner_id === me.id)) back('/tasks', { err: 'רק בעל הרשימה יכול לנהל אותה' });
  return t;
};

export async function deleteTopicAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('id'));
  const t = await ownTopic(me, id);
  await q(`delete from topics where id = $1`, [id]);
  await audit(me.id, 'delete', 'topic', id, { name: t.name }, null);
  revalidatePath('/tasks');
  back('/tasks', { msg: 'הרשימה נמחקה (המשימות שלה עברו ל"ללא רשימה")' });
}

export async function renameTopicAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('id'));
  const t = await ownTopic(me, id);
  const name = str(fd, 'name', 80) || t.name;
  const color = COLORS.includes(fd.get('color')) ? fd.get('color') : t.color;
  await q(`update topics set name = $1, color = $2 where id = $3`, [name, color, id]);
  revalidatePath('/tasks');
  back(`/tasks?list=${id}`, { msg: 'הרשימה עודכנה' });
}

// שיתוף רשימה עם משתמש — חברי הרשימה רואים ועורכים את כל המשימות שבה
export async function shareTopicAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('id'));
  const t = await ownTopic(me, id);
  const uids = fd.getAll('user_id').map((x) => intOrNull(x)).filter((x) => x && x !== t.owner_id);
  if (!uids.length) back(`/tasks?list=${id}`, { err: 'לא נבחרו משתמשים' });
  const added = await q(`insert into topic_members (topic_id, user_id, added_by) select $1, u.id, $2 from users u where u.id = any($3::int[]) and u.active
    on conflict do nothing returning user_id`, [id, me.id, uids]);
  if (!t.owner_id) await q(`update topics set owner_id = $1 where id = $2`, [me.id, id]);
  await audit(me.id, 'share', 'topic', id, null, { users: added.map((a) => a.user_id) });
  if (fd.get('notify') === 'on' && added.length) {
    await notify(added.map((a) => a.user_id), { title: `${me.full_name} שיתף איתך את הרשימה "${t.name}"`, body: 'אפשר לצפות ולערוך את המשימות ברשימה', link: `/tasks?list=${id}` });
  }
  revalidatePath('/tasks');
  back(`/tasks?list=${id}`, { msg: added.length ? `הרשימה שותפה עם ${added.length} משתמשים` : 'המשתמשים כבר משותפים' });
}

export async function unshareTopicAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('id'));
  const uid = intOrNull(fd.get('user_id'));
  if (uid !== me.id) await ownTopic(me, id);
  await q(`delete from topic_members where topic_id = $1 and user_id = $2`, [id, uid]);
  await audit(me.id, 'unshare', 'topic', id, null, { user: uid });
  revalidatePath('/tasks');
  back(uid === me.id ? '/tasks' : `/tasks?list=${id}`, { msg: uid === me.id ? 'יצאת מהרשימה' : 'השיתוף הוסר' });
}

export async function editCommentAction(fd) {
  const me = await requireUser();
  const cid = intOrNull(fd.get('id'));
  const c = await one(`select * from task_comments where id = $1`, [cid]);
  if (!c || c.user_id !== me.id) back('/tasks', { err: 'אפשר לערוך רק תגובות שלך' });
  const body = str(fd, 'body', 4000);
  if (!body) back(backTo(fd, `/tasks?task=${c.task_id}`), { err: 'התגובה ריקה' });
  await q(`update task_comments set body = $1, edited_at = now() where id = $2`, [body, cid]);
  await audit(me.id, 'edit_comment', 'task', c.task_id, { body: c.body }, { body });
  back(backTo(fd, `/tasks?task=${c.task_id}`), { msg: 'התגובה עודכנה' });
}

// תזכורות: עובד מגדיר לעצמו, מנהל/יוצר המשימה — גם לאחראי
export async function addReminderAction(fd) {
  const me = await requireUser();
  const id = intOrNull(fd.get('task_id'));
  const t = await getVisibleTask(me, id);
  if (!t) back('/tasks', { err: 'משימה לא נמצאה' });
  const at = fromLocalInput(str(fd, 'remind_at', 16));
  if (!at) back(backTo(fd, `/tasks?task=${id}`), { err: 'יש לבחור תאריך ושעה לתזכורת' });
  let uid = intOrNull(fd.get('user_id')) || me.id;
  if (uid !== me.id && !(me.role === 'admin' || (t.created_by === me.id || t.list_member))) uid = me.id;
  await q(`insert into task_reminders (task_id, user_id, remind_at, note, email, created_by) values ($1,$2,$3,$4,$5,$6)`,
    [id, uid, at, str(fd, 'note', 300) || null, fd.get('email') === 'on', me.id]);
  await audit(me.id, 'reminder', 'task', id, null, { user_id: uid, remind_at: at });
  back(backTo(fd, `/tasks?task=${id}`), { msg: 'התזכורת נקבעה' });
}

export async function deleteReminderAction(fd) {
  const me = await requireUser();
  const r = await one(`select * from task_reminders where id = $1`, [intOrNull(fd.get('id'))]);
  if (!r || !(me.role === 'admin' || r.created_by === me.id || r.user_id === me.id)) back('/tasks', { err: 'אין הרשאה' });
  await q(`delete from task_reminders where id = $1`, [r.id]);
  back(backTo(fd, `/tasks?task=${r.task_id}`), { msg: 'התזכורת נמחקה' });
}
