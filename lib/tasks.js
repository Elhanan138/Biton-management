import 'server-only';
import { one } from './db';

// עובד רואה משימות שהוקצו לו, שיצר, שתויג בהן, או של הכפופים לו.
// מנהל מערכת רשאי לראות הכל (full), אבל ברשימת המשימות ברירת המחדל שלו היא כמו של כולם.
export function taskScope(me, alias = 't', paramIndex = 1, full = me.role === 'admin') {
  const p = `$${paramIndex}`;
  if (full) return `(${p}::int is not null)`; // הפרמטר חייב להופיע בשאילתה
  // מנהל בהיררכיה רואה גם את המשימות של כל מי שמתחתיו
  return `(${alias}.assignee_id = ${p} or ${alias}.created_by = ${p}
    or exists (select 1 from task_watchers w where w.task_id = ${alias}.id and w.user_id = ${p})
    or ${alias}.topic_id in (${myListsSql(p)})
    or ${alias}.assignee_id in (with recursive sub as (select id from users where manager_id = ${p}
         union select u.id from users u join sub on u.manager_id = sub.id) select id from sub))`;
}

// רשימות שאני הבעלים או חבר בהן (שיתוף)
export const myListsSql = (p) => `select id from topics where owner_id = ${p} union select topic_id from topic_members where user_id = ${p}`;
// רשימות שמוצגות לי: ציבוריות (ללא בעלים), שלי ומשותפות איתי. מנהל מערכת רואה הכל.
export function visibleTopicsSql(me, p = '$1') {
  return me.role === 'admin' ? `(${p}::int is not null)` : `(tp.owner_id is null or tp.id in (${myListsSql(p)}))`;
}
export async function canUseTopic(me, topicId) {
  if (!topicId) return true;
  return !!(await one(`select 1 from topics tp where tp.id = $2 and ${visibleTopicsSql(me)}`, [me.id, topicId]));
}

export async function getVisibleTask(me, id) {
  const t = await one(
    `select t.*, (t.topic_id in (${myListsSql('$1')})) as list_member, tp.name as topic_name, a.full_name as assignee_name, c.full_name as creator_name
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
