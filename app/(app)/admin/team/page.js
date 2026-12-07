import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { q } from '@/lib/db';
import { initials } from '@/lib/util';
import { updateTeamMemberAction } from '@/app/actions/admin';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import AutoSelect from '@/components/AutoSelect';

export default async function TeamPage({ searchParams }) {
  const sp = await searchParams;
  await requireAdmin();
  const users = await q(
    `select u.id, u.full_name, u.email, u.role, u.job_title, u.department, u.manager_id,
       (select count(*)::int from tasks t where t.assignee_id = u.id and t.status <> 'done') as open_tasks,
       exists (select 1 from shifts s where s.user_id = u.id and s.clock_out is null) as on_shift
     from users u where u.active order by u.full_name`
  );
  const byId = Object.fromEntries(users.map((u) => [u.id, u]));
  const kids = (id) => users.filter((u) => (u.manager_id && byId[u.manager_id] ? u.manager_id : null) === id);
  // צאצאים — כדי לא להציע מנהל שיוצר מעגל
  const desc = (id, acc = new Set()) => { for (const k of kids(id)) if (!acc.has(k.id)) { acc.add(k.id); desc(k.id, acc); } return acc; };
  const depts = [...new Set(users.map((u) => u.department).filter(Boolean))].sort();
  const deptFilter = sp.dept || '';

  const Node = ({ u, depth }) => {
    const sub = kids(u.id);
    return (
      <li>
        <div className="org-node">
          <span className="avatar">{initials(u.full_name)}</span>
          <span style={{ minWidth: 0 }}>
            <Link href={`/admin/users/${u.id}`} style={{ fontWeight: 600 }}>{u.full_name}</Link>
            <div className="sub" style={{ fontSize: 12.5 }}>{[u.job_title, u.department].filter(Boolean).join(' · ') || '—'}</div>
          </span>
          <span className="row" style={{ gap: 4, marginInlineStart: 'auto' }}>
            {u.on_shift && <span className="chip chip-success">במשמרת</span>}
            {u.role === 'admin' && <span className="chip chip-primary">מנהל מערכת</span>}
            {sub.length > 0 && <span className="chip" title="כפיפים ישירים"><Icon name="users" size={12} />{sub.length}</span>}
          </span>
        </div>
        {sub.length > 0 && <ul className="org-tree">{sub.map((k) => <Node key={k.id} u={k} depth={depth + 1} />)}</ul>}
      </li>
    );
  };
  const roots = kids(null);
  const rows = deptFilter ? users.filter((u) => (u.department || '') === deptFilter) : users;

  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div><h1>הצוות שלי</h1><div className="sub">{users.length} עובדים פעילים · מבנה ארגוני ושיוך מנהלים</div></div>
        <Link href="/admin/users/new" className="btn btn-primary"><Icon name="plus" size={16} />הוספת עובד</Link>
      </div>

      <div className="stack">
        <div className="card">
          <div className="card-title"><h2>מבנה ארגוני</h2></div>
          {users.length === 0 ? <div className="empty">אין עובדים</div> : <ul className="org-tree root">{roots.map((u) => <Node key={u.id} u={u} depth={0} />)}</ul>}
        </div>

        <div className="card">
          <div className="card-title spread">
            <h2>שיוך היררכיה</h2>
            {depts.length > 0 && (
              <form className="row" style={{ gap: 4 }}>
                <AutoSelect className="input" name="dept" defaultValue={deptFilter} style={{ width: 150 }}>
                  <option value="">כל המחלקות</option>{depts.map((d) => <option key={d} value={d}>{d}</option>)}
                </AutoSelect>
              </form>
            )}
          </div>
          <datalist id="depts">{depts.map((d) => <option key={d} value={d} />)}</datalist>
          {rows.map((u) => {
            const blocked = desc(u.id);
            return (
              <form key={u.id} action={updateTeamMemberAction} className="team-row">
                <input type="hidden" name="id" value={u.id} />
                <span className="row" style={{ gap: 8, flexWrap: 'nowrap', minWidth: 0 }}>
                  <span className="avatar">{initials(u.full_name)}</span>
                  <span style={{ minWidth: 0 }}><b style={{ fontWeight: 600 }}>{u.full_name}</b><div className="sub" style={{ fontSize: 12 }}>{u.open_tasks} משימות פתוחות</div></span>
                </span>
                <label className="field"><span className="sub" style={{ fontSize: 12 }}>מנהל ישיר</span>
                  <AutoSelect className="input" name="manager_id" defaultValue={u.manager_id || ''}>
                    <option value="">— ללא (ראש היררכיה) —</option>
                    {users.filter((m) => m.id !== u.id && !blocked.has(m.id)).map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                  </AutoSelect></label>
                <label className="field"><span className="sub" style={{ fontSize: 12 }}>תפקיד</span><input className="input" name="job_title" defaultValue={u.job_title || ''} /></label>
                <label className="field"><span className="sub" style={{ fontSize: 12 }}>מחלקה</span><input className="input" name="department" list="depts" defaultValue={u.department || ''} /></label>
                <Submit className="btn btn-sm" title="שמירה"><Icon name="check" size={15} /></Submit>
              </form>
            );
          })}
        </div>
      </div>
    </>
  );
}
