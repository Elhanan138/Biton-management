import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { q } from '@/lib/db';
import { fmtRelative, fmtDateTime, fmtTime, toLocalInput, todayIso } from '@/lib/util';
import { markAllReadAction } from '@/app/actions/org';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import Pager from '@/components/Pager';
import { paginate } from '@/lib/paging';

// אייקון לפי היעד של ההתראה
function kind(link = '') {
  if (link.startsWith('/tasks')) return ['tasks', 'k-task'];
  if (link.startsWith('/requests') || link.startsWith('/attendance')) return ['clock', 'k-att'];
  if (link.startsWith('/payslips')) return ['wallet', 'k-pay'];
  if (link.startsWith('/documents')) return ['file', 'k-doc'];
  return ['bell', ''];
}

function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export default async function NotificationsPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const onlyUnread = sp.f === 'unread';
  const rows = await q(`select * from notifications where user_id = $1 order by created_at desc limit 150`, [me.id]);
  const unread = rows.filter((r) => !r.read_at).length;
  const shown = onlyUnread ? rows.filter((r) => !r.read_at) : rows;
  const pg = paginate(shown, sp.page);
  const today = todayIso(), yest = addDays(today, -1), week = addDays(today, -6);
  const day = (n) => toLocalInput(n.created_at).slice(0, 10);
  const groups = [
    ['היום', (n) => day(n) === today],
    ['אתמול', (n) => day(n) === yest],
    ['השבוע', (n) => day(n) < yest && day(n) >= week],
    ['קודם', (n) => day(n) < week],
  ].map(([label, fn]) => ({ label, items: pg.items.filter(fn) })).filter((g) => g.items.length);

  return (
    <>
      <div className="page-head">
        <div><h1>התראות</h1><div className="sub">{unread ? `${unread} חדשות שלא נקראו` : 'הכל נקרא'}</div></div>
        <div className="row" style={{ gap: 8 }}>
          {unread > 0 && <form action={markAllReadAction}><Submit className="btn"><Icon name="check" size={16} />סימון הכל כנקרא</Submit></form>}
          {me.role === 'admin' && <Link href="/admin/notifications" className="btn"><Icon name="settings" size={16} />הגדרות התראות</Link>}
        </div>
      </div>
      <nav className="doc-cats" style={{ marginBottom: 14 }} aria-label="סינון">
        <Link href="/notifications" className={`qchip ${!onlyUnread ? 'on' : ''}`}>הכל</Link>
        <Link href="/notifications?f=unread" className={`qchip ${onlyUnread ? 'on' : ''}`}>לא נקראו{unread ? ` · ${unread}` : ''}</Link>
      </nav>
      {groups.length === 0 && <div className="card empty">{onlyUnread ? 'אין התראות שלא נקראו 🎉' : 'אין התראות'}</div>}
      {groups.map((g) => (
        <section key={g.label} style={{ marginBottom: 16 }}>
          <h2 className="inbox-h">{g.label}</h2>
          <div className="card" style={{ padding: '0 16px' }}>
            {g.items.map((n) => {
              const [ic, cls] = kind(n.link || '');
              return (
                <div key={n.id} className={`inbox-row ${n.read_at ? '' : 'unread'}`}>
                  <span className="inbox-dot" aria-label={n.read_at ? undefined : 'לא נקראה'} />
                  <span className={`inbox-ic ${cls}`}><Icon name={ic} size={18} /></span>
                  <div className="inbox-txt">
                    <b>{n.title}</b>
                    {n.body && <div className="sub">{n.body}</div>}
                    <div className="sub inbox-time" title={fmtDateTime(n.created_at)}>{g.label === 'היום' || g.label === 'אתמול' ? fmtTime(n.created_at) : fmtRelative(n.created_at)}</div>
                  </div>
                  {n.link
                    ? <a href={`/api/notifications/${n.id}`} className={`btn btn-sm ${n.read_at ? '' : 'btn-primary'}`}>פתיחה</a>
                    : !n.read_at && <a href={`/api/notifications/${n.id}`} className="btn btn-sm">סימון כנקרא</a>}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <Pager p={pg} path="/notifications" params={sp} unit="התראות" />
    </>
  );
}
