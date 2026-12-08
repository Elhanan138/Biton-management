import { requireUser } from '@/lib/auth';
import FileInput from '@/components/FileInput';
import { q } from '@/lib/db';
import { fmtDate, fmtRelative, fileSize } from '@/lib/util';
import { uploadDocumentAction, deleteDocumentAction } from '@/app/actions/org';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import Pager from '@/components/Pager';
import { paginate } from '@/lib/paging';
import FileView from '@/components/FileView';
import NotifyPreview from '@/components/NotifyPreview';
import Link from 'next/link';
import { SearchBox } from '@/components/Filters';

export default async function DocumentsPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const isAdmin = me.role === 'admin';
  const docs = await q(`select id, category, title, name, mime, size, created_at from documents order by category, title`);
  const cats = [...new Set(docs.map((d) => d.category))];
  const cat = cats.includes(sp.cat) ? sp.cat : '';
  const term = String(sp.q || '').trim().toLowerCase();
  const shown = docs.filter((d) => (!cat || d.category === cat) && (!term || `${d.title} ${d.name} ${d.category}`.toLowerCase().includes(term)));
  const href = (c) => { const p = new URLSearchParams(); if (c) p.set('cat', c); if (sp.q) p.set('q', sp.q); const x = p.toString(); return x ? `/documents?${x}` : '/documents'; };
  const pg = paginate(shown, sp.page, 12);
  const ext = (d) => (String(d.name || '').split('.').pop() || '').toUpperCase().slice(0, 4) || 'קובץ';
  return (
    <>
      <Flash sp={sp} />
      <div className="page-head"><div><h1>מסמכים ונהלים</h1><div className="sub">{docs.length} מסמכים · ספרייה מרכזית לכל העובדים</div></div></div>
      {isAdmin && (
        <details className="card inline" style={{ marginBottom: 14 }}>
          <summary className="spread"><h3 className="row" style={{ gap: 8 }}><Icon name="upload" size={18} />העלאת מסמך חדש</h3><Icon name="plus" /></summary>
          <form action={uploadDocumentAction} className="form-grid" style={{ marginTop: 12 }}>
            <div className="field"><label>כותרת</label><input className="input" name="title" placeholder="נוהל עבודה מהבית" /></div>
            <div className="field"><label>קטגוריה</label><input className="input" name="category" list="cats" placeholder="נהלים" />
              <datalist id="cats">{cats.map((c) => <option key={c} value={c} />)}</datalist></div>
            <div className="field full"><label>קובץ (עד 4MB)</label><FileInput required /></div>
            <div className="full row" style={{ gap: 4 }}><label className="check"><input type="checkbox" name="notify" defaultChecked />לשלוח התראה לכל העובדים</label><NotifyPreview title="מסמך חדש: {title}" body={'נוסף לקטגוריה "{category}"'} link="/documents" recipients="כל העובדים" /></div>
            <div className="full"><Submit><Icon name="upload" size={16} />העלאה</Submit></div>
          </form>
        </details>
      )}
      {docs.length === 0 ? <div className="card empty">עוד לא הועלו מסמכים</div> : (
        <>
          <div className="doc-bar">
            <nav className="doc-cats" aria-label="קטגוריות">
              <Link href={href('')} className={`qchip ${!cat ? 'on' : ''}`}>הכל · {docs.length}</Link>
              {cats.map((c) => <Link key={c} href={href(c)} className={`qchip ${cat === c ? 'on' : ''}`}>{c}</Link>)}
            </nav>
            <SearchBox placeholder="חיפוש מסמך…" />
          </div>
          {shown.length === 0 ? <div className="card empty">לא נמצאו מסמכים</div> : (
            <div className="doc-grid">
              {pg.items.map((d) => (
                <article key={d.id} className="doc-card">
                  <FileView src={`/api/files/document/${d.id}`} name={d.name || d.title} mime={d.mime} className="doc-thumb" title={`פתיחה: ${d.title}`}>
                    {String(d.mime).startsWith('image/')
                      ? <img src={`/api/files/document/${d.id}?view=1`} alt="" loading="lazy" />
                      : <span className="doc-paper"><i /><i /><i /><i /><i /></span>}
                    <span className="doc-ext">{ext(d)}</span>
                  </FileView>
                  <div className="doc-body">
                    <b className="doc-title">{d.title}</b>
                    <span className="sub">{d.category} · {fileSize(d.size)}</span>
                    <div className="doc-foot">
                      <span className="sub" title={fmtDate(d.created_at)}>{fmtRelative(d.created_at)}</span>
                      <span className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
                        <a className="icon-btn" href={`/api/files/document/${d.id}`} download aria-label={`הורדה: ${d.title}`} title="הורדה"><Icon name="download" size={17} /></a>
                        {isAdmin && <form action={deleteDocumentAction}><input type="hidden" name="id" value={d.id} /><Submit className="icon-btn" confirm="למחוק את המסמך?" title="מחיקה"><Icon name="trash" size={17} /></Submit></form>}
                        <FileView src={`/api/files/document/${d.id}`} name={d.name || d.title} mime={d.mime} className="btn btn-sm">פתיחה</FileView>
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
          <Pager p={pg} path="/documents" params={sp} unit="מסמכים" />
        </>
      )}
    </>
  );
}
