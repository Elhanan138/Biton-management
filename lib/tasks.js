import 'server-only';
import { one } from './db';

// עובד רואה רק משימות שהוקצו לו, שיצר, או שתויג בהן. מנהל רואה הכל.
export function taskScope(me, alias = 't', paramIndex = 1) {
  const p = `$${paramIndex}`;
  if (me.role === 'admin') return `(${p}::int is not null)`; // הפרמטר חייב להופיע בשאילתה
  return `(${alias}.assignee_id = ${p} or ${alias}.created_by = ${p}
    or exists (select 1 from task_watchers w where w.task_id = ${alias}.id and w.user_id = ${p}))`;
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
