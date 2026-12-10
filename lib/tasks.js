import 'server-only';
import { one } from './db';

// עובד רואה משימות שהוקצו לו, שיצר, שתויג בהן, ברשימות שלו/משותפות איתו, או של הכפופים לו.
// full: מנהל מערכת ("כל הארגון") רואה גם משימות של אחרים — חוץ ממשימות ברשימות פרטיות שאינו שותף בהן.
// מנהל מוצר (superadmin) רואה הכל.
export function taskScope(me, alias = 't', paramIndex = 1, full = me.role === 'admin') {
  const p = `$${paramIndex}`;
  if (full && me.is_superadmin) return `(${p}::int is not null)`;
  const personal = `${alias}.assignee_id = ${p} or ${alias}.created_by = ${p}
    or exists (select 1 from task_watchers w where w.task_id = ${alias}.id and w.user_id = ${p})
    or ${alias}.topic_id in (${myListsSql(p)})`;
  if (full) return `(${personal} or ${alias}.topic_id is null)`;
  // מנהל בהיררכיה רואה גם את המשימות של כל מי שמתחתיו (אלא אם הן ברשימה פרטית שאינו שותף בה)
  return `(${personal}
    or (${alias}.topic_id is null and ${alias}.assignee_id in (with recursive sub as (select id from users where manager_id = ${p}
         union select u.id from users u join sub on u.manager_id = sub.id) select id from sub)))`;
}

// רשימות שאני הבעלים או חבר בהן (שיתוף)
export const myListsSql = (p) => `select id from topics where owner_id = ${p} union select topic_id from topic_members where user_id = ${p}`;
// רשימות שמוצגות לי: רק שיצרתי או ששותפו איתי. מנהל מוצר (superadmin) רואה הכל.
export function visibleTopicsSql(me, p = '$1') {
  return me.is_superadmin ? `(${p}::int is not null)` : `(tp.id in (${myListsSql(p)}))`;
}
export const canManageTopic = (me, t) => !!t && (me.is_superadmin || t.owner_id === me.id);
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
