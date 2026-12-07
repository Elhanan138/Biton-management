import { requireAdmin } from '@/lib/auth';
import SettingsTabs from '@/components/SettingsTabs';
import { q } from '@/lib/db';
import { fmtDate, initials } from '@/lib/util';
import { toggleOnboardingAction, saveOnboardingItemAction, deleteOnboardingItemAction } from '@/app/actions/org';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';

export default async function OnboardingPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireAdmin();
  const isAdmin = me.role === 'admin';
  const items = await q(
    `select i.*, p.done_at from onboarding_items i
     left join onboarding_progress p on p.item_id = i.id and p.user_id = $1
     where i.active order by i.sort, i.id`,
    [me.id]
  );
  const done = items.filter((i) => i.done_at).length;
  const team = isAdmin ? await q(
    `select u.id, u.full_name, u.start_date,
       (select count(*)::int from onboarding_progress p join onboarding_items i on i.id = p.item_id where i.active and p.user_id = u.id) as done
     from users u where u.active order by u.start_date desc nulls last, u.full_name`
  ) : [];
  return (
    <>
      <Flash sp={sp} />
      <SettingsTabs active="/admin/onboarding" />
      <div className="page-head"><div><div className="sub">צ׳קליסט הצטרפות לארגון</div></div></div>
      <div className="grid g2 collapse" style={{ alignItems: 'start' }}>
        <div className="card">
          <div className="card-title"><h2>הצ׳קליסט שלי</h2><span className="sub">{done}/{items.length}</span></div>
          {items.length > 0 && <div className="progress" style={{ marginBottom: 10 }}><div style={{ width: `${Math.round((done / items.length) * 100)}%` }} /></div>}
          {items.length === 0 && <div className="empty">{isAdmin ? 'הוסף פריטים לצ׳קליסט כדי שהעובדים יראו אותם' : 'אין פריטי קליטה'}</div>}
          {items.map((i) => (
            <form key={i.id} action={toggleOnboardingAction} className="list-row" style={{ alignItems: 'flex-start' }}>
              <input type="hidden" name="item_id" value={i.id} /><input type="hidden" name="back" value="/admin/onboarding" />
              <span className="row" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                <Submit className="icon-btn" title={i.done_at ? 'סימון כלא בוצע' : 'סימון כבוצע'}>
                  <span style={{ width: 20, height: 20, borderRadius: 6, border: '1.5px solid ' + (i.done_at ? 'var(--primary)' : 'var(--border)'), background: i.done_at ? 'var(--primary)' : 'transparent', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                    {i.done_at && <Icon name="check" size={14} />}
                  </span>
                </Submit>
                <span><span style={{ fontWeight: 500, textDecoration: i.done_at ? 'line-through' : 'none' }}>{i.title}</span>
                  {i.description && <div className="sub" style={{ whiteSpace: 'pre-wrap' }}>{i.description}</div>}
                  {i.done_at && <div className="sub" style={{ fontSize: 12 }}>בוצע {fmtDate(i.done_at)}</div>}</span>
              </span>
            </form>
          ))}
        </div>

        {isAdmin && (
          <div className="stack">
            <div className="card">
              <div className="card-title"><h2>התקדמות עובדים</h2></div>
              {team.map((u) => (
                <div key={u.id} className="list-row">
                  <span className="row" style={{ gap: 8 }}><span className="avatar">{initials(u.full_name)}</span>{u.full_name}</span>
                  <span className="row" style={{ gap: 8, minWidth: 130 }}>
                    <div className="progress" style={{ flex: 1 }}><div style={{ width: `${items.length ? Math.round((u.done / items.length) * 100) : 0}%` }} /></div>
                    <span className="sub" style={{ fontSize: 12.5 }}>{u.done}/{items.length}</span>
                  </span>
                </div>
              ))}
            </div>
            <div className="card">
              <div className="card-title"><h2>עריכת פריטים</h2></div>
              {items.map((i) => (
                <details key={i.id} className="inline list-row" style={{ display: 'block' }}>
                  <summary className="spread"><span>{i.title}</span><Icon name="edit" size={15} /></summary>
                  <form action={saveOnboardingItemAction} className="stack" style={{ marginTop: 8 }}>
                    <input type="hidden" name="id" value={i.id} />
                    <input className="input" name="title" defaultValue={i.title} required />
                    <textarea className="input" name="description" defaultValue={i.description || ''} />
                    <div className="row"><Submit className="btn btn-sm btn-primary">שמירה</Submit>
                      <Submit formAction={deleteOnboardingItemAction} className="btn btn-sm btn-danger" confirm="למחוק את הפריט?">מחיקה</Submit></div>
                  </form>
                </details>
              ))}
              <form action={saveOnboardingItemAction} className="stack" style={{ marginTop: 12 }}>
                <input className="input" name="title" placeholder="פריט חדש — למשל: חתימה על טופס 101" required />
                <textarea className="input" name="description" placeholder="הסבר / קישור (לא חובה)" style={{ minHeight: 56 }} />
                <div><Submit className="btn btn-sm"><Icon name="plus" size={15} />הוספה</Submit></div>
              </form>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
