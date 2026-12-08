import Pager from '@/components/Pager';
import { paginate } from '@/lib/paging';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { q, one } from '@/lib/db';
import { fmtDateTime, fmtRelative, initials } from '@/lib/util';
import { DEV_KIND, DEV_KIND_COLOR, DEV_KIND_ICON, DEV_STEPS, DEV_STATUS, DEV_STATUS_CHIP, DEV_PRIORITY, DEV_PRIORITY_CHIP } from '@/lib/dev';
import { createDevItemAction, updateDevItemAction, deleteDevItemAction, devCommentAction, devFileAction } from '@/app/actions/dev';
import { SearchBox, ParamSelect } from '@/components/Filters';
import { AutoInput, AutoTextarea } from '@/components/Auto';
import AutoSelect from '@/components/AutoSelect';
import QuickUpload from '@/components/QuickUpload';
import Submit from '@/components/Submit';
import Donut from '@/components/Donut';
import Icon from '@/components/Icon';
import SheetClose from '@/components/SheetClose';
import FileView from '@/components/FileView';

// פיתוח ושיפורים — מרכז פריטי פיתוח למנהל מוצר (בהשראת התמיכה ב-Blossom, ללא SLA)
export default async function DevPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  if (!me.is_superadmin) redirect('/?err=' + encodeURIComponent('אין הרשאה לעמוד זה'));
  const f = {
    q: (sp.q || '').trim(), kind: DEV_KIND[sp.kind] ? sp.kind : '', status: DEV_STATUS[sp.status] || sp.status === 'all' ? sp.status : '',
    pri: DEV_PRIORITY[sp.pri] ? sp.pri : '', view: sp.view === 'kanban' ? 'kanban' : 'list', item: Number(sp.item) || 0, add: sp.new === '1',
  };
  const qs = (o) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...o })) if (v && !(k === 'view' && v === 'list')) p.set(k === 'add' ? 'new' : k, v === true ? '1' : String(v));
    return `/dev${p.size ? `?${p}` : ''}`;
  };
  const here = qs({}), base = qs({ item: 0 });
  const all = await q(`select d.*, u.full_name as creator, (select count(*)::int from dev_item_comments c where c.item_id = d.id) as comments,
    (select count(*)::int from dev_item_files x where x.item_id = d.id) as files from dev_items d left join users u on u.id = d.created_by order by d.updated_at desc`);
  const items = all.filter((t) => (!f.q || `${t.title} ${t.description || ''} #${t.id}`.toLowerCase().includes(f.q.toLowerCase()))
    && (!f.kind || t.kind === f.kind) && (!f.pri || t.priority === f.pri)
    && (f.status === 'all' || (f.status ? t.status === f.status : !['done', 'frozen'].includes(t.status)) || f.view === 'kanban' && !f.status));
  const cnt = (k, v) => all.filter((t) => t[k] === v).length;
  const openN = all.filter((t) => !['done', 'frozen'].includes(t.status)).length;
  const fCount = [f.kind, f.status, f.pri].filter(Boolean).length;

  const Row = ({ t }) => (
    <Link href={qs({ item: t.id })} scroll={false} className={`dev-row ${f.item === t.id ? 'on' : ''}`}>
      <span className="dev-ic" style={{ color: DEV_KIND_COLOR[t.kind], background: `color-mix(in srgb, ${DEV_KIND_COLOR[t.kind]} 12%, transparent)` }}><Icon name={DEV_KIND_ICON[t.kind]} size={15} /></span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ fontWeight: 500 }}>{t.title}</span>
        <span className="row sub" style={{ gap: 8, fontSize: 12 }}>#{t.id} · {DEV_KIND[t.kind]} · {fmtRelative(t.updated_at)}{t.comments > 0 && <span className="row" style={{ gap: 2 }}>· {t.comments} תגובות</span>}{t.files > 0 && <span className="row" style={{ gap: 2 }}>· <Icon name="clip" size={11} />{t.files}</span>}</span>
      </span>
      {['high', 'blocker'].includes(t.priority) && <span className={`chip ${DEV_PRIORITY_CHIP[t.priority]}`}>{DEV_PRIORITY[t.priority]}</span>}
      <span className={`chip ${DEV_STATUS_CHIP[t.status]}`}>{DEV_STATUS[t.status]}</span>
    </Link>
  );

  return (
    <>
      <div className="page-head">
        <div><h1>פיתוח ושיפורים</h1><div className="sub">מרכז ניהול תקלות, שיפורים ופיצ׳רים · {openN} פתוחים</div></div>
        <Link href={qs({ add: !f.add, item: 0 })} scroll={false} className="btn btn-primary"><Icon name={f.add ? 'x' : 'plus'} size={16} />{f.add ? 'ביטול' : 'פריט חדש'}</Link>
      </div>

      {f.add && (
        <form action={createDevItemAction} className="card dev-new">
          <input type="hidden" name="back" value={qs({ item: 0, add: false })} />
          <div className="card-title"><h3>פריט פיתוח חדש</h3><span className="sub" style={{ fontSize: 13 }}>ככל שהתיאור מפורט יותר, קל יותר לטפל</span></div>
          <div className="dev-kinds">
            {Object.entries(DEV_KIND).map(([k, l], i) => (
              <label key={k} className="dev-kind"><input type="radio" name="kind" value={k} defaultChecked={i === 0} />
                <span><Icon name={DEV_KIND_ICON[k]} size={18} style={{ color: DEV_KIND_COLOR[k] }} />{l}</span></label>))}
          </div>
          <div className="form-grid">
            <div className="field full"><label>נושא</label><input className="input" name="title" required autoFocus placeholder="תאר בקצרה את הנושא..." /></div>
            <div className="field full"><label>תיאור</label><textarea className="input" name="description" rows={5} placeholder="מה קורה, מה ציפית שיקרה, וצעדים לשחזור..." /></div>
            <div className="field"><label>דחיפות</label><select className="input" name="priority" defaultValue="medium">{Object.entries(DEV_PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="field"><label>קבצים מצורפים (צילומי מסך)</label><input className="input" type="file" name="files" multiple /></div>
          </div>
          <div style={{ marginTop: 10 }}><Submit>שליחה</Submit></div>
        </form>
      )}

      <div className="dev-top">
        <div className="kpis" style={{ flex: 2 }}>
          {DEV_STEPS.map(([k, l]) => <Link key={k} href={qs({ status: f.status === k ? '' : k, item: 0 })} className={`kpi ${f.status === k ? 'kpi-on' : ''}`}><div className="l">{l}</div><div className="v">{cnt('status', k)}</div></Link>)}
        </div>
        <div className="card donut-box" style={{ flex: 1, margin: 0, minWidth: 260 }}>
          <Donut parts={Object.keys(DEV_KIND).map((k) => ({ value: cnt('kind', k), color: DEV_KIND_COLOR[k] }))} center={all.length} label="פריטים" />
          <ul className="donut-legend">{Object.entries(DEV_KIND).map(([k, l]) => <li key={k}><span className="dot" style={{ background: DEV_KIND_COLOR[k] }} />{l}<b>{cnt('kind', k)}</b></li>)}</ul>
        </div>
      </div>

      <div className="filter-bar">
        <SearchBox placeholder="חיפוש לפי נושא, תיאור או #מספר…" />
        <details className="hd-pop">
          <summary className={`btn btn-sm ${fCount ? 'btn-on' : ''}`}><Icon name="filter" size={14} />סינון{fCount > 0 && ` · ${fCount}`}</summary>
          <div className="hd-pop-body stack" style={{ gap: 10 }}>
                <div className="sheet-title-row"><b>סינון</b><SheetClose label="✕" className="icon-btn sheet-x" /></div>
            <ParamSelect name="status" label="סטטוס" value={f.status} options={[['', 'פתוחים'], ['all', 'הכל'], ...Object.entries(DEV_STATUS)]} />
            <ParamSelect name="kind" label="סוג" value={f.kind} options={[['', 'כל הסוגים'], ...Object.entries(DEV_KIND)]} />
            <ParamSelect name="pri" label="דחיפות" value={f.pri} options={[['', 'כל הדחיפויות'], ...Object.entries(DEV_PRIORITY)]} />
            <div className="spread"><span className="sub" style={{ fontSize: 12.5 }}>{items.length} תוצאות</span>{fCount > 0 && <Link href={qs({ kind: '', status: '', pri: '' })} className="sub" style={{ color: 'var(--primary)', fontSize: 13 }}>נקה הכל</Link>}</div>
                <span className="sheet-done"><SheetClose label="הצגת תוצאות" /></span>
          </div>
        </details>
        <span style={{ flex: 1 }} />
        <nav className="tabs" aria-label="תצוגה">
          <Link href={qs({ view: 'list' })} className={f.view === 'list' ? 'on' : ''}><Icon name="list" size={14} />רשימה</Link>
          <Link href={qs({ view: 'kanban' })} className={f.view === 'kanban' ? 'on' : ''}><Icon name="kanban" size={14} />קנבן</Link>
        </nav>
      </div>

      {f.view === 'list' ? (
        items.length === 0 ? <div className="card empty">{all.length ? 'אין פריטים שתואמים לסינון' : 'עדיין אין פריטים · לחצו "פריט חדש"'}</div>
          : <div className="card" style={{ padding: 6 }}>{paginate(items, sp.page).items.map((t) => <Row key={t.id} t={t} />)}<Pager p={paginate(items, sp.page)} path="/dev" params={{ ...sp, item: '' }} unit="פריטים" /></div>
      ) : (
        <div className="kanban">
          {[...DEV_STEPS, ['frozen', 'הוקפאה']].map(([s, l]) => {
            const col = items.filter((t) => t.status === s);
            return <div key={s} className="kcol"><div className="spread"><b style={{ fontSize: 14 }}>{l}</b><span className="chip">{col.length}</span></div>{col.map((t) => <Row key={t.id} t={t} />)}</div>;
          })}
        </div>
      )}

      {f.item > 0 && <DevPanel id={f.item} me={me} self={here} close={base} />}
    </>
  );
}

async function DevPanel({ id, self, close }) {
  const t = await one(`select d.*, u.full_name as creator from dev_items d left join users u on u.id = d.created_by where d.id = $1`, [id]);
  if (!t) return null;
  const [comments, files] = await Promise.all([
    q(`select c.*, u.full_name from dev_item_comments c left join users u on u.id = c.user_id where c.item_id = $1 order by c.created_at`, [id]),
    q(`select id, name, mime, size from dev_item_files where item_id = $1 order by id`, [id]),
  ]);
  const H = () => <><input type="hidden" name="id" value={t.id} /><input type="hidden" name="back" value={self} /></>;
  const stepIdx = DEV_STEPS.findIndex(([k]) => k === t.status);
  return (
    <>
      <Link href={close} scroll={false} className="sheet-back" aria-label="סגירה" />
      <aside className="sheet" role="dialog" aria-label={`פריט ${t.id}`}>
        <div className="sheet-head">
          <span className="chip">#{t.id}</span>
          <span className="chip" style={{ color: DEV_KIND_COLOR[t.kind] }}><Icon name={DEV_KIND_ICON[t.kind]} size={12} /> {DEV_KIND[t.kind]}</span>
          <span style={{ marginInlineStart: 'auto' }} className="row">
            <QuickUpload action={devFileAction} hidden={{ id: t.id, back: self }} />
            <form action={updateDevItemAction}><H /><input type="hidden" name="status" value={t.status === 'frozen' ? 'new' : 'frozen'} />
              <Submit className="icon-btn" title={t.status === 'frozen' ? 'שחרור הקפאה' : 'הקפאה'}><Icon name={t.status === 'frozen' ? 'history' : 'lock'} size={16} /></Submit></form>
            <form action={deleteDevItemAction}><H /><Submit className="icon-btn" confirm="למחוק את הפריט?" title="מחיקה"><Icon name="trash" size={16} /></Submit></form>
            <Link href={close} scroll={false} className="icon-btn" aria-label="סגירה"><Icon name="x" size={18} /></Link>
          </span>
        </div>

        <div className={`stepper ${t.status === 'frozen' ? 'frozen' : ''}`}>
          {DEV_STEPS.map(([k, l], i) => (
            <form key={k} action={updateDevItemAction} className={`step ${i < stepIdx ? 'past' : i === stepIdx ? 'cur' : ''}`}><H /><input type="hidden" name="status" value={k} />
              <button title={`העברה ל${l}`}><span className="step-dot">{i < stepIdx ? <Icon name="check" size={12} /> : i + 1}</span>{l}</button></form>
          ))}
        </div>
        {t.status === 'frozen' && <div className="chip" style={{ marginBottom: 8 }}><Icon name="lock" size={12} /> הפריט מוקפא</div>}

        <form action={updateDevItemAction} className="stack" style={{ gap: 12 }}>
          <H />
          <AutoInput className="sheet-title" name="title" defaultValue={t.title} required aria-label="נושא" />
          <div className="sheet-props">
            <span className="sub">סוג</span><AutoSelect className="input" name="kind" defaultValue={t.kind}>{Object.entries(DEV_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</AutoSelect>
            <span className="sub">דחיפות</span><AutoSelect className="input" name="priority" defaultValue={t.priority}>{Object.entries(DEV_PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</AutoSelect>
            <span className="sub">נפתח</span><span>{fmtDateTime(t.created_at)} · {t.creator || '—'}</span>
            {t.done_at && <><span className="sub">בוצע</span><span>{fmtDateTime(t.done_at)}</span></>}
          </div>
          <div><div className="sub" style={{ fontSize: 13, marginBottom: 4 }}>תיאור</div><AutoTextarea className="input" name="description" defaultValue={t.description || ''} rows={5} placeholder="מה קורה, מה ציפית שיקרה, וצעדים לשחזור..." /></div>
          <div><div className="sub" style={{ fontSize: 13, marginBottom: 4 }}>פתרון / סיכום</div><AutoTextarea className="input" name="resolution" defaultValue={t.resolution || ''} rows={3} placeholder="מה בוצע ואיך נפתר..." /></div>
        </form>

        {files.length > 0 && (
          <section className="sheet-sec"><h3><Icon name="clip" size={15} /> קבצים</h3>
            <div className="dev-files">{files.map((x) => (
              <span key={x.id} className="dev-file"><FileView src={`/api/files/dev/${x.id}`} name={x.name} mime={x.mime} className="row" style={{ gap: 4 }}><Icon name="file" size={14} />{x.name}</FileView>
                <form action={devFileAction}><H /><input type="hidden" name="delete" value={x.id} /><Submit className="icon-btn" title="מחיקה" confirm="למחוק את הקובץ?"><Icon name="x" size={12} /></Submit></form></span>))}</div>
          </section>
        )}

        <section className="sheet-sec">
          <h3>שרשור {comments.length > 0 && <span className="chip">{comments.length}</span>}</h3>
          <div className="chat">{comments.map((c) => (
            <div key={c.id} className="bubble mine"><div className="row sub" style={{ gap: 6, fontSize: 12 }}><span className="avatar" style={{ width: 20, height: 20, fontSize: 9 }}>{initials(c.full_name || '?')}</span>{c.full_name} · {fmtRelative(c.created_at)}</div><div style={{ whiteSpace: 'pre-wrap' }}>{c.body}</div></div>))}</div>
          <form action={devCommentAction} className="row" style={{ gap: 6, flexWrap: 'nowrap', marginTop: 8 }}><H />
            <textarea className="input" name="body" rows={2} required placeholder="עדכון, הערה או שאלה..." style={{ flex: 1 }} /><Submit className="btn btn-primary btn-sm"><Icon name="send" size={14} /></Submit></form>
        </section>
      </aside>
    </>
  );
}
