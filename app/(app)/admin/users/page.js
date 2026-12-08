import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { q } from '@/lib/db';
import { fmtMoney, initials, ROLE_LABEL, WEEKDAYS } from '@/lib/util';
import Flash from '@/components/Flash';
import Icon from '@/components/Icon';
import Pager from '@/components/Pager';
import { paginate } from '@/lib/paging';
import Submit from '@/components/Submit';
import { startImpersonationAction } from '@/app/actions/impersonate';
import { createInviteAction, revokeInviteAction } from '@/app/actions/invites';
import CopyLink from '@/components/CopyLink';
import { headers } from 'next/headers';
import { fmtDateTime, fmtRelative } from '@/lib/util';
import { SearchBox, ParamSelect } from '@/components/Filters';

export default async function UsersPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireAdmin();
  const users = await q(
    `select u.*, exists (select 1 from shifts s where s.user_id = u.id and s.clock_out is null) as working,
       greatest((select max(clock_in) from shifts s where s.user_id = u.id), (select max(created_at) from audit_log a where a.actor_id = u.id)) as last_seen
     from users u order by u.active desc, u.full_name`
  );
  const depts = [...new Set(users.map((u) => u.department).filter(Boolean))].sort();
  const f = { q: String(sp.q || '').trim().toLowerCase(), role: ['admin', 'employee', 'inactive'].includes(sp.role) ? sp.role : '', dept: depts.includes(sp.dept) ? sp.dept : '' };
  const shown = users.filter((u) => (!f.q || `${u.full_name} ${u.email} ${u.job_title || ''}`.toLowerCase().includes(f.q))
    && (f.role === 'inactive' ? !u.active : (!f.role || (u.active && u.role === f.role)))
    && (!f.dept || u.department === f.dept));
  const pg = paginate(shown, sp.page);
  const qs = (o) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries({ q: sp.q || '', role: f.role, dept: f.dept, ...o })) if (v) p.set(k, v); const x = p.toString(); return x ? `/admin/users?${x}` : '/admin/users'; };
  const counts = { '': users.filter((u) => u.active).length, admin: users.filter((u) => u.active && u.role === 'admin').length, employee: users.filter((u) => u.active && u.role === 'employee').length, inactive: users.filter((u) => !u.active).length };
  const invites = await q(`select i.*, u.full_name as creator from invites i left join users u on u.id = i.created_by
    where not i.revoked and i.expires_at > now() and i.uses < i.max_uses order by i.created_at desc`);
  const h = await headers();
  const base = (process.env.APP_URL || `https://${h.get('host')}`).replace(/\/$/, '');
  return (
    <>
      <Flash sp={sp} />
      <div className="page-head">
        <div><h1>עובדים והרשאות</h1><div className="sub">{users.filter((u) => u.active).length} פעילים</div></div>
        <Link href="/admin/users/new" className="btn btn-primary"><Icon name="plus" size={16} />עובד חדש</Link>
      </div>
      <div className="filter-bar" style={{ marginBottom: 12 }}>
        <SearchBox placeholder="חיפוש לפי שם, אימייל או תפקיד…" />
        <nav className="qchips" aria-label="סינון לפי הרשאה">
          {[['', 'פעילים'], ['admin', 'מנהלים'], ['employee', 'עובדים'], ['inactive', 'לא פעילים']].map(([k, l]) => (
            <Link key={k || 'all'} href={qs({ role: k })} className={`qchip ${f.role === k ? 'on' : ''}`}>{l} · {counts[k]}</Link>
          ))}
        </nav>
        {depts.length > 0 && <ParamSelect name="dept" label="" value={f.dept} options={[['', 'כל המחלקות'], ...depts.map((d) => [d, d])]} />}
      </div>
      <div className="card">
        {shown.length === 0 && <div className="empty">לא נמצאו עובדים</div>}
        <div className="table-wrap">
          <table className="table users-table">
            <thead><tr><th>עובד</th><th>הרשאה</th><th>מחלקה</th><th>שעות</th><th>ימים</th><th>תעריף</th><th>פעילות אחרונה</th><th>סטטוס</th>{me.is_superadmin && <th></th>}</tr></thead>
            <tbody>
              {pg.items.map((u) => (
                <tr key={u.id}>
                  <td><Link href={`/admin/users/${u.id}`} className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><span className="avatar">{initials(u.full_name)}</span>
                    <span><span style={{ fontWeight: 500 }}>{u.full_name}</span><div className="sub" style={{ fontSize: 12.5 }} dir="ltr">{u.email}</div></span></Link></td>
                  <td><span className={`chip ${u.role === 'admin' ? 'chip-primary' : ''}`}>{u.is_superadmin ? 'מנהל מוצר' : ROLE_LABEL[u.role]}</span></td>
                  <td data-l="מחלקה">{[u.department, u.job_title].filter(Boolean).join(' · ') || '—'}</td>
                  <td data-l="שעות">{u.shift_start ? `${String(u.shift_start).slice(0, 5)}–${String(u.shift_end || '').slice(0, 5)}` : `${Number(u.daily_hours)} ש׳`}</td>
                  <td className="sub" data-l="ימים">{(u.work_days || []).map((d) => WEEKDAYS[d]).join(' ')}</td>
                  <td data-l="תעריף">{fmtMoney(u.hourly_rate)}</td>
                  <td className="sub" data-l="פעילות אחרונה" title={u.last_seen ? fmtDateTime(u.last_seen) : ''}>{u.last_seen ? fmtRelative(u.last_seen) : 'עדיין לא'}</td>
                  <td>{!u.active ? <span className="chip">לא פעיל</span> : u.working ? <span className="chip chip-success">במשמרת</span> : <span className="chip">פעיל</span>}</td>
                  {me.is_superadmin && <td>{u.active && u.id !== me.id && (
                    <form action={startImpersonationAction}><input type="hidden" name="user_id" value={u.id} />
                      <Submit className="btn btn-sm btn-ghost" title={`צפייה במערכת כ-${u.full_name}`}><Icon name="eye" size={14} />התחזות</Submit></form>)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager p={pg} path="/admin/users" params={sp} unit="עובדים" />
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <div className="card-title"><h3 className="row" style={{ gap: 6 }}><Icon name="share" size={16} style={{ color: 'var(--primary)' }} />קישורי הרשמה</h3><span className="sub" style={{ fontSize: 13 }}>שלחו קישור — הנרשמים מקבלים את ההרשאה שנבחרה</span></div>
        <form action={createInviteAction} className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label className="fsel"><span>הרשאה</span><select className="input" name="role" defaultValue="admin"><option value="admin">מנהל מערכת</option><option value="employee">עובד</option></select></label>
          <label className="fsel"><span>מספר הרשמות</span><input className="input" type="number" name="uses" min="1" max="50" defaultValue="5" style={{ width: 100 }} /></label>
          <label className="fsel"><span>תוקף (ימים)</span><input className="input" type="number" name="days" min="1" max="30" defaultValue="7" style={{ width: 100 }} /></label>
          <label className="fsel" style={{ flex: 1, minWidth: 160 }}><span>הערה</span><input className="input" name="note" placeholder="למשל: מנהלי אתרים" /></label>
          <Submit className="btn btn-primary"><Icon name="plus" size={15} />יצירת קישור</Submit>
        </form>
        {invites.length > 0 && <div style={{ marginTop: 12 }}>{invites.map((i) => {
          const url = `${base}/join/${i.token}`;
          return (
            <div key={i.token} className="list-row" style={{ flexWrap: 'wrap', gap: 8 }}>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span className="row" style={{ gap: 6 }}><span className={`chip ${i.role === 'admin' ? 'chip-primary' : ''}`}>{i.role === 'admin' ? 'מנהל מערכת' : 'עובד'}</span>{i.note && <b style={{ fontSize: 14 }}>{i.note}</b>}<span className="sub" style={{ fontSize: 12.5 }}>{i.uses}/{i.max_uses} נרשמו · בתוקף עד {fmtDateTime(i.expires_at)}</span></span>
                <div className="sub" dir="ltr" style={{ fontSize: 12, wordBreak: 'break-all', textAlign: 'start' }}>{url}</div>
              </span>
              <span className="row" style={{ gap: 6 }}><CopyLink url={url} />
                <form action={revokeInviteAction}><input type="hidden" name="token" value={i.token} /><Submit className="btn btn-sm btn-ghost" confirm="לבטל את הקישור?">ביטול</Submit></form></span>
            </div>
          );
        })}</div>}
      </div>
    </>
  );
}
