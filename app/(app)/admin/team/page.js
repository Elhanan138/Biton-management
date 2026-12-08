import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { q } from '@/lib/db';
import { initials, fmtHours, fmtTime } from '@/lib/util';
import { updateTeamMemberAction } from '@/app/actions/admin';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import AutoSelect from '@/components/AutoSelect';
import SubNav from '@/components/SubNav';
import Pager from '@/components/Pager';
import { paginate } from '@/lib/paging';

export default async function TeamPage({ searchParams }) {
  const sp = await searchParams;
  await requireAdmin();
  const users = await q(
    `select u.id, u.full_name, u.email, u.role, u.job_title, u.department, u.manager_id,
       (select count(*)::int from tasks t where t.assignee_id = u.id and t.status <> 'done') as open_tasks,
       (select count(*)::int from tasks t where t.assignee_id = u.id and t.status <> 'done' and t.due_date < (now() at time zone 'Asia/Jerusalem')::date) as late_tasks,
       (select count(*)::int from tasks t where t.assignee_id = u.id and t.status = 'stuck') as stuck_tasks,
       (select count(*)::int from tasks t where t.assignee_id = u.id and t.completed_at >= date_trunc('month', now() at time zone 'Asia/Jerusalem') at time zone 'Asia/Jerusalem') as done_month,
       (select coalesce(sum(extract(epoch from (coalesce(s.clock_out, now()) - s.clock_in)) / 3600), 0)::float from shifts s
          where s.user_id = u.id and s.clock_in >= date_trunc('month', now() at time zone 'Asia/Jerusalem') at time zone 'Asia/Jerusalem') as hours_month,
       exists (select 1 from shifts s where s.user_id = u.id and s.clock_out is null) as on_shift,
       (select min(s.clock_in) from shifts s where s.user_id = u.id and s.clock_out is null) as open_since,
       (select coalesce(sum(extract(epoch from (coalesce(s.clock_out, now()) - s.clock_in)) / 3600), 0)::float from shifts s
          where s.user_id = u.id and s.clock_in >= ((((now() at time zone 'Asia/Jerusalem')::date - extract(dow from now() at time zone 'Asia/Jerusalem')::int))::timestamp at time zone 'Asia/Jerusalem')) as hours_week,
       u.daily_hours, u.work_days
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
            {u.open_tasks > 0 && <Link href={`/tasks?who=${u.id}`} className={`chip ${u.late_tasks ? 'chip-danger' : ''}`} title="משימות פתוחות">{u.open_tasks} משימות{u.late_tasks ? ` · ${u.late_tasks} באיחור` : ''}</Link>}
            {u.role === 'admin' && <span className="chip chip-primary">מנהל מערכת</span>}
            {sub.length > 0 && <span className="chip" title="כפיפים ישירים"><Icon name="users" size={12} />{sub.length}</span>}
          </span>
        </div>
        {sub.length > 0 && <ul className="org-tree">{sub.map((k) => <Node key={k.id} u={k} depth={depth + 1} />)}</ul>}
      </li>
    );
  };
  const roots = kids(null);
  const managers = users.filter((u) => kids(u.id).length > 0);
  const rows = deptFilter ? users.filter((u) => (u.department || '') === deptFilter) : users;
  const tab = ['teams', 'org', 'assign'].includes(sp.tab) ? sp.tab : 'now';
  const TABS = [
    { href: '/admin/team', label: 'מי עובד עכשיו', icon: 'live' },
    { href: '/admin/team?tab=teams', label: 'סיכום צוותים', icon: 'chart' },
    { href: '/admin/team?tab=org', label: 'מבנה ארגוני', icon: 'users' },
    { href: '/admin/team?tab=assign', label: 'שיוך מנהלים ותפקידים', icon: 'edit' },
  ];
  const ppl = paginate([...users].sort((a, b) => Number(b.on_shift) - Number(a.on_shift) || a.full_name.localeCompare(b.full_name, 'he')), sp.page, 12);
  const apg = paginate(rows, sp.page);

  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div><h1>הצוות שלי</h1><div className="sub">{users.length} עובדים פעילים · מבנה ארגוני ושיוך מנהלים</div></div>
        <Link href="/admin/users/new" className="btn btn-primary"><Icon name="plus" size={16} />הוספת עובד</Link>
      </div>

      <div style={{ marginBottom: 16 }}><SubNav items={TABS} active={tab === 'now' ? '/admin/team' : `/admin/team?tab=${tab}`} label="הצוות שלי" /></div>

      {tab === 'now' && (<>
      <div className="card-title" style={{ marginBottom: 8 }}><h2>מי עובד עכשיו</h2><span className="sub">{users.filter((u) => u.on_shift).length} מתוך {users.length} במשמרת</span></div>
      <div className="people">
        {ppl.items.map((u) => {
          const target = Number(u.daily_hours || 0) * (u.work_days || [0, 1, 2, 3, 4]).length;
          const pct = target ? Math.min(100, Math.round((u.hours_week / target) * 100)) : 0;
          return (
            <article key={u.id} className={`card person ${u.on_shift ? 'on' : ''}`}>
              <div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                <span className="avatar person-av">{initials(u.full_name)}<i /></span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <Link href={`/admin/users/${u.id}`} style={{ fontWeight: 600, display: 'block' }}>{u.full_name}</Link>
                  <div className={u.on_shift ? 'person-st' : 'sub'}>{u.on_shift ? `במשמרת מאז ${fmtTime(u.open_since)}` : 'לא במשמרת'}</div>
                </div>
              </div>
              <div>
                <div className="spread sub" style={{ fontSize: 13 }}><span>השבוע</span><span><b style={{ color: 'var(--foreground)' }}>{fmtHours(u.hours_week)}</b>{target ? ` / ${fmtHours(target)}` : ''}</span></div>
                <div className="progress" style={{ marginTop: 4 }}><span style={{ width: `${pct}%`, background: 'var(--primary)' }} /></div>
              </div>
              <div className="sub" style={{ fontSize: 13 }}>{u.open_tasks} משימות פתוחות{u.late_tasks ? <span style={{ color: 'var(--destructive)' }}> · {u.late_tasks} באיחור</span> : ''}</div>
              <div className="row" style={{ gap: 6 }}>
                <Link href={`/attendance?user=${u.id}`} className="btn btn-sm" style={{ flex: 1 }}><Icon name="clock" size={14} />נוכחות</Link>
                <Link href={`/tasks?who=${u.id}`} className="btn btn-sm" style={{ flex: 1 }}><Icon name="tasks" size={14} />משימות</Link>
              </div>
            </article>
          );
        })}
      </div>
      <Pager p={ppl} path="/admin/team" params={sp} unit="עובדים" />
      </>)}

      {tab === 'teams' && (
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-title"><h2>סיכום צוותים</h2><span className="sub" style={{ fontSize: 13 }}>החודש · כולל כל הכפופים (ישירים ועקיפים)</span></div>
        <div className="table-wrap"><table className="table">
          <thead><tr><th>צוות</th><th>אנשים</th><th>במשמרת</th><th>משימות פתוחות</th><th>באיחור</th><th>תקועות</th><th>הושלמו החודש</th><th>שעות החודש</th></tr></thead>
          <tbody>
            {[...managers, null].map((m) => {
              const members = m ? [m, ...[...desc(m.id)].map((id) => byId[id])] : users;
              const sum = (k) => members.reduce((a, u) => a + (Number(u[k]) || 0), 0);
              return (
                <tr key={m ? m.id : 'all'} style={m ? undefined : { fontWeight: 600, background: 'var(--muted)' }}>
                  <td>{m ? <span className="row" style={{ gap: 6 }}><span className="avatar" style={{ width: 22, height: 22, fontSize: 10 }}>{initials(m.full_name)}</span>הצוות של {m.full_name}</span> : 'כל הארגון'}</td>
                  <td>{members.length}</td>
                  <td>{members.filter((u) => u.on_shift).length}</td>
                  <td>{sum('open_tasks')}</td>
                  <td>{sum('late_tasks') ? <span className="chip chip-danger">{sum('late_tasks')}</span> : 0}</td>
                  <td>{sum('stuck_tasks') ? <span className="chip chip-danger">{sum('stuck_tasks')}</span> : 0}</td>
                  <td>{sum('done_month')}</td>
                  <td>{fmtHours(sum('hours_month'))}</td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
        {managers.length === 0 && <div className="sub" style={{ fontSize: 13, marginTop: 8 }}>שייכו מנהלים ישירים בלשונית "שיוך מנהלים ותפקידים" כדי לראות נתונים לפי צוות</div>}
      </div>
      )}

      {tab === 'org' && (
        <div className="card">
          <div className="card-title"><h2>מבנה ארגוני</h2></div>
          {users.length === 0 ? <div className="empty">אין עובדים</div> : <ul className="org-tree root">{roots.map((u) => <Node key={u.id} u={u} depth={0} />)}</ul>}
        </div>
      )}

      {tab === 'assign' && (
        <div className="card">
          <div className="card-title spread">
            <h2>שיוך מנהלים ותפקידים</h2>
            {depts.length > 0 && (
              <form className="row" style={{ gap: 4 }}>
                <input type="hidden" name="tab" value="assign" />
                <AutoSelect className="input" name="dept" defaultValue={deptFilter} style={{ width: 150 }}>
                  <option value="">כל המחלקות</option>{depts.map((d) => <option key={d} value={d}>{d}</option>)}
                </AutoSelect>
              </form>
            )}
          </div>
          <datalist id="depts">{depts.map((d) => <option key={d} value={d} />)}</datalist>
          {apg.items.map((u) => {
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
          <Pager p={apg} path="/admin/team" params={sp} unit="עובדים" />
        </div>
      )}
    </>
  );
}
