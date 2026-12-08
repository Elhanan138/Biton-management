import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { q } from '@/lib/db';
import SettingsTabs from '@/components/SettingsTabs';
import Icon from '@/components/Icon';
import Submit from '@/components/Submit';
import SheetClose from '@/components/SheetClose';
import { SearchBox } from '@/components/Filters';
import { EscClose } from '@/components/Auto';
import NotifEditor from '@/components/NotifEditor';
import { BUILTIN, TRIGGERS, CATS, RECIPIENTS, byKey, trigByKey } from '@/lib/notifCatalog';
import { toggleNotifAction, saveNotifAction, resetNotifAction, testNotifAction, saveCustomAction, deleteCustomAction, runCustomNowAction } from '@/app/actions/notifs';

const PAGE = '/admin/notifications';

function Toggle({ on, keyName, cid, label, self }) {
  return (
    <form action={toggleNotifAction} className="nt-toggle">
      {keyName && <input type="hidden" name="key" value={keyName} />}{cid && <input type="hidden" name="cid" value={cid} />}<input type="hidden" name="back" value={self} />
      <button className={`swb ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={`${on ? 'כיבוי' : 'הפעלה'}: ${label}`} title={on ? 'פעיל — לחיצה לכיבוי' : 'כבוי — לחיצה להפעלה'}><i /></button>
    </form>
  );
}

function Row({ href, icon, name, desc, on, email, tag, toggle }) {
  return (
    <div className={`nt-row ${on ? '' : 'off'}`}>
      <Link href={href} scroll={false} className="nt-main">
        <span className="ne-ic"><Icon name={icon} size={17} /></span>
        <span className="grow"><b>{name}</b><span className="sub">{desc}</span></span>
        <span className="nt-chips">{email && <span className="chip chip-primary"><Icon name="send" size={11} />מייל</span>}{tag && <span className="chip">{tag}</span>}</span>
        <span className="nt-edit"><Icon name="edit" size={14} /><span className="hide-sm">עריכה</span></span>
      </Link>
      {toggle}
    </div>
  );
}

export default async function NotificationsPage({ searchParams }) {
  const me = await requireAdmin();
  const sp = await searchParams;
  const [settings, customs, users] = await Promise.all([
    q(`select key, enabled, email, title, body from notif_settings`),
    q(`select * from custom_notifs order by created_at`),
    q(`select id, full_name from users where active order by full_name`),
  ]);
  const st = Object.fromEntries(settings.map((s) => [s.key, s]));
  const term = String(sp.q || '').trim();
  const match = (...t) => !term || t.join(' ').includes(term);
  const qs = term ? `q=${encodeURIComponent(term)}` : '';
  const link = (p) => `${PAGE}?${[qs, p].filter(Boolean).join('&')}`;
  const self = link('');
  const close = qs ? `${PAGE}?${qs}` : PAGE;

  const items = BUILTIN.map((d) => {
    const s = st[d.key];
    return { ...d, on: s ? s.enabled : true, email: s?.email ?? d.email, customized: !!(s && (s.title || s.body != null || s.email != null || !s.enabled)) };
  });
  const activeCount = items.filter((i) => i.on).length + customs.filter((c) => c.enabled).length;
  const total = items.length + customs.length;
  const mailReady = !!process.env.RESEND_API_KEY;

  // חלונית עריכה
  let editor = null;
  if (sp.edit && byKey(sp.edit)) {
    const d = items.find((i) => i.key === sp.edit), s = st[d.key];
    editor = { def: d, custom: false, init: { title: s?.title || d.title, body: s?.body ?? d.body, enabled: d.on, email: d.email, customized: d.customized } };
  } else if (sp.c) {
    const c = customs.find((x) => String(x.id) === String(sp.c)), t = c && trigByKey(c.trigger);
    if (t) editor = { def: t, custom: true, init: { cid: c.id, name: c.name, title: c.title, body: c.body, enabled: c.enabled, email: c.email, recipients: c.recipients, param: c.param == null ? null : Number(c.param) } };
  } else if (sp.new && trigByKey(sp.new)) {
    const t = trigByKey(sp.new);
    editor = { def: t, custom: true, init: { name: t.label, title: t.title, body: t.body, enabled: true, email: false, recipients: t.recipients, param: t.param?.def ?? null } };
  }
  const actions = editor?.custom
    ? { save: saveCustomAction, test: testNotifAction, run: runCustomNowAction, del: deleteCustomAction }
    : { save: saveNotifAction, test: testNotifAction, reset: resetNotifAction };

  const cats = Object.keys(CATS).filter((c) => c !== 'custom');
  const visibleCustoms = customs.filter((c) => match(c.name, c.title, trigByKey(c.trigger)?.label || ''));

  return (
    <>
      <SettingsTabs active={PAGE} />
      <div className="page-head">
        <div className="sub">כל ההתראות שהמערכת שולחת — הפעלה וכיבוי, נוסח, מייל ושליחת טסט. {activeCount} מתוך {total} פעילות.</div>
        <div className="row" style={{ gap: 8 }}>
          <details className="hd-pop">
            <summary className="btn"><Icon name="send" size={14} />שליחת טסט</summary>
            <div className="hd-pop-body" style={{ width: 320 }}>
              <div className="sheet-title-row"><b>שליחת התראת טסט</b></div>
              <form action={testNotifAction} className="stack" style={{ gap: 10 }}>
                <input type="hidden" name="back" value={self} />
                <div className="field"><label>התראה</label><select className="input" name="key" required defaultValue="">
                  <option value="" disabled>בחירת התראה…</option>
                  {cats.map((c) => <optgroup key={c} label={CATS[c]}>{items.filter((i) => i.cat === c).map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}</optgroup>)}
                </select></div>
                <div className="field"><label>אל</label><select className="input" name="to" defaultValue={me.id}>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}{u.id === me.id ? ' (אני)' : ''}</option>)}</select></div>
                <Submit><Icon name="send" size={14} />שליחה</Submit>
              </form>
              <div className="sheet-done" style={{ marginTop: 8 }}><SheetClose label="ביטול" className="btn" /></div>
            </div>
          </details>
          <Link href={link('new=1')} scroll={false} className="btn btn-primary"><Icon name="plus" size={14} />התראה מותאמת</Link>
        </div>
      </div>

      {!mailReady && <div className="nt-note"><Icon name="alert" size={15} />שליחת מיילים עדיין לא מחוברת — כרגע כל ההתראות מגיעות לפעמון במערכת בלבד.</div>}

      <div className="nt-search"><SearchBox placeholder="חיפוש התראה…" /></div>

      {cats.map((c) => {
        const list = items.filter((i) => i.cat === c && match(i.label, i.to, i.when, i.title));
        if (!list.length) return null;
        return (
          <section key={c} className="nt-cat">
            <h3>{CATS[c]} <span className="sub">{list.filter((i) => i.on).length}/{list.length}</span></h3>
            <div className="card nt-list">
              {list.map((i) => <Row key={i.key} href={link(`edit=${i.key}`)} icon={i.icon} name={i.label} desc={`${i.to} · ${i.when}`} on={i.on} email={i.email}
                tag={i.customized && (st[i.key]?.title || st[i.key]?.body != null) ? 'נוסח מותאם' : null}
                toggle={<Toggle on={i.on} keyName={i.key} label={i.label} self={self} />} />)}
            </div>
          </section>
        );
      })}

      <section className="nt-cat">
        <h3>{CATS.custom} <span className="sub">{customs.filter((c) => c.enabled).length}/{customs.length}</span></h3>
        {visibleCustoms.length ? (
          <div className="card nt-list">
            {visibleCustoms.map((c) => {
              const t = trigByKey(c.trigger);
              const desc = [t && t.label !== c.name ? t.label : '', t?.param && c.param != null ? `${t.param.label}: ${Number(c.param)} ${t.param.unit}` : '', c.recipients.map((r) => RECIPIENTS[r]).join(', ')].filter(Boolean).join(' · ');
              return <Row key={c.id} href={link(`c=${c.id}`)} icon={t?.icon || 'bell'} name={c.name} desc={desc} on={c.enabled} email={c.email}
                toggle={<Toggle on={c.enabled} cid={c.id} label={c.name} self={self} />} />;
            })}
          </div>
        ) : (
          <Link href={link('new=1')} scroll={false} className="card nt-empty"><Icon name="plus" size={18} /><span><b>יצירת התראה מותאמת</b><span className="sub">למשל: עובד שלא החתים יציאה, חריגת שעות, משימות באיחור</span></span></Link>
        )}
      </section>

      {sp.new === '1' && (
        <div className="sheet-wrap">
          <EscClose href={close} />
          <Link href={close} scroll={false} className="sheet-back" aria-label="סגירה" />
          <aside className="sheet nt-sheet" role="dialog" aria-label="יצירת התראה מותאמת">
            <div className="ne-head"><div className="grow"><b>יצירת התראה מותאמת</b><div className="sub">בחרו מה יפעיל את ההתראה</div></div>
              <Link href={close} scroll={false} className="icon-btn" aria-label="סגירה"><Icon name="x" size={18} /></Link></div>
            <div className="ne-body">
              {cats.map((c) => {
                const list = TRIGGERS.filter((t) => t.cat === c);
                if (!list.length) return null;
                return (
                  <div key={c}><h4 className="nt-trig-cat">{CATS[c]}</h4>
                    {list.map((t) => (
                      <Link key={t.key} href={link(`new=${t.key}`)} scroll={false} className="nt-trig">
                        <span className="ne-ic"><Icon name={t.icon} size={16} /></span>
                        <span className="grow"><b>{t.label}</b><span className="sub">{t.info}</span></span>
                        <Icon name="chevron" size={16} className="nt-chev" />
                      </Link>
                    ))}
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      {editor && (
        <div className="sheet-wrap">
          <EscClose href={close} />
          <Link href={close} scroll={false} className="sheet-back" aria-label="סגירה" />
          <aside className="sheet nt-sheet" role="dialog" aria-label="עריכת התראה">
            <NotifEditor key={`${editor.def.key}-${editor.init.cid || ''}`} def={editor.def} init={editor.init} custom={editor.custom}
              users={users} meId={me.id} self={editor.custom ? link(sp.c ? `c=${sp.c}` : `new=${editor.def.key}`) : link(`edit=${editor.def.key}`)} close={close} actions={actions} />
          </aside>
        </div>
      )}
    </>
  );
}
