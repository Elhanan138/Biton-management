import 'server-only';
import { one } from './db';

// עובד רואה משימות שהוקצו לו, שיצר, שתויג בהן, או של הכפופים לו. מנהל מערכת רואה הכל.
export function taskScope(me, alias = 't', paramIndex = 1) {
  const p = `$${paramIndex}`;
  if (me.role === 'admin') return `(${p}::int is not null)`; // הפרמטר חייב להופיע בשאילתה
  // מנהל בהיררכיה רואה גם את המשימות של כל מי שמתחתיו
  return `(${alias}.assignee_id = ${p} or ${alias}.created_by = ${p}
    or exists (select 1 from task_watchers w where w.task_id = ${alias}.id and w.user_id = ${p})
    or ${alias}.assignee_id in (with recursive sub as (select id from users where manager_id = ${p}
         union select u.id from users u join sub on u.manager_id = sub.id) select id from sub))`;
}

export async function getVisibleTask(me, id) {
  const t = await one(
    `select t.*, tp.name as topic_name, a.full_name as assignee_name, c.full_name as creator_name
     from tasks t left join topics tp on tp.id = t.topic_id
     left join users a on a.id = t.assignee_id left join users c on c.id = t.created_by
     where t.id = $2 and ${taskScope(me)}`,
    [me.id, id]
  );
  return t;
}

// מזהי כל הכפופים (ישירים ועקיפים) של משתמש
export async function subordinateIds(userId) {
  const { q } = await import('./db');
  const rows = await q(`with recursive sub as (select id from users where manager_id = $1 and active
     union select u.id from users u join sub on u.manager_id = sub.id where u.active) select id from sub`, [userId]);
  return rows.map((r) => r.id);
}
