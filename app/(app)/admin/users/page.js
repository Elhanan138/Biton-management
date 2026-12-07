import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { q } from '@/lib/db';
import { fmtMoney, initials, ROLE_LABEL, WEEKDAYS } from '@/lib/util';
import Flash from '@/components/Flash';
import Icon from '@/components/Icon';
import Submit from '@/components/Submit';
import { startImpersonationAction } from '@/app/actions/impersonate';

export default async function UsersPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireAdmin();
  const users = await q(
    `select u.*, exists (select 1 from shifts s where s.user_id = u.id and s.clock_out is null) as working
     from users u order by u.active desc, u.full_name`
  );
  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div><h1>עובדים והרשאות</h1><div className="sub">{users.filter((u) => u.active).length} פעילים</div></div>
        <Link href="/admin/users/new" className="btn btn-primary"><Icon name="plus" size={16} />עובד חדש</Link>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>עובד</th><th>הרשאה</th><th>שעות</th><th>ימים</th><th>תעריף</th><th>סטטוס</th>{me.is_superadmin && <th></th>}</tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td><Link href={`/admin/users/${u.id}`} className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><span className="avatar">{initials(u.full_name)}</span>
                    <span><span style={{ fontWeight: 500 }}>{u.full_name}</span><div className="sub" style={{ fontSize: 12.5 }} dir="ltr">{u.email}</div></span></Link></td>
                  <td><span className={`chip ${u.role === 'admin' ? 'chip-primary' : ''}`}>{u.is_superadmin ? 'מנהל מוצר' : ROLE_LABEL[u.role]}</span></td>
                  <td>{u.shift_start ? `${String(u.shift_start).slice(0, 5)}–${String(u.shift_end || '').slice(0, 5)}` : `${Number(u.daily_hours)} ש׳`}</td>
                  <td className="sub">{(u.work_days || []).map((d) => WEEKDAYS[d]).join(' ')}</td>
                  <td>{fmtMoney(u.hourly_rate)}</td>
                  <td>{!u.active ? <span className="chip">לא פעיל</span> : u.working ? <span className="chip chip-success">במשמרת</span> : <span className="chip">פעיל</span>}</td>
                  {me.is_superadmin && <td>{u.active && u.id !== me.id && (
                    <form action={startImpersonationAction}><input type="hidden" name="user_id" value={u.id} />
                      <Submit className="btn btn-sm btn-ghost" title={`צפייה במערכת כ-${u.full_name}`}><Icon name="eye" size={14} />התחזות</Submit></form>)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
