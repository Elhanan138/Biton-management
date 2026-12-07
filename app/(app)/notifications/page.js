import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { fmtRelative, fmtDateTime } from '@/lib/util';
import { markAllReadAction } from '@/app/actions/org';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import NotifyPreview from '@/components/NotifyPreview';

export default async function NotificationsPage() {
  const me = await requireUser();
  const rows = await q(`select * from notifications where user_id = $1 order by created_at desc limit 100`, [me.id]);
  const unread = rows.filter((r) => !r.read_at).length;
  return (
    <>
      <div className="page-head">
        <div><h1>התראות</h1><div className="sub">{unread ? `${unread} שלא נקראו` : 'הכל נקרא'}</div></div>
        {unread > 0 && <form action={markAllReadAction}><Submit className="btn btn-sm"><Icon name="check" size={15} />סמן הכל כנקרא</Submit></form>}
      </div>
      <div className="card">
        {rows.length === 0 && <div className="empty">אין התראות</div>}
        {rows.map((n) => (
          <div key={n.id} className="row" style={{ flexWrap: 'nowrap', gap: 4, borderBottom: '1px solid var(--border)' }}>
          <a href={`/api/notifications/${n.id}`} className="list-row" style={{ alignItems: 'flex-start', flex: 1, borderBottom: 'none' }}>
            <span className="row" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              <span className="dot" style={{ marginTop: 8, background: n.read_at ? 'transparent' : 'var(--primary)' }} />
              <span><span style={{ fontWeight: n.read_at ? 400 : 500 }}>{n.title}</span>
                {n.body && <div className="sub" style={{ whiteSpace: 'pre-wrap', fontSize: 13.5 }}>{n.body}</div>}</span>
            </span>
            <span className="sub" style={{ fontSize: 12, whiteSpace: 'nowrap' }}><span title={fmtDateTime(n.created_at)}>{fmtRelative(n.created_at)}</span></span>
          </a>
          <NotifyPreview title={n.title} body={n.body || ''} link={n.link} />
          </div>
        ))}
      </div>
    </>
  );
}
