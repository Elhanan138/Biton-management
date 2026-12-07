import { requireUser } from '@/lib/auth';
import FileInput from '@/components/FileInput';
import { q } from '@/lib/db';
import { fmtDate, fileSize } from '@/lib/util';
import { uploadDocumentAction, deleteDocumentAction } from '@/app/actions/org';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';
import NotifyPreview from '@/components/NotifyPreview';

export default async function DocumentsPage({ searchParams }) {
  const sp = await searchParams;
  const me = await requireUser();
  const isAdmin = me.role === 'admin';
  const docs = await q(`select id, category, title, name, mime, size, created_at from documents order by category, title`);
  const cats = [...new Set(docs.map((d) => d.category))];
  const viewable = (m) => /^(application\/pdf|image\/(png|jpeg|webp|gif))$/.test(m);
  return (
    <>
      <Flash sp={sp} />
      <div className="page-head"><div><h1>מסמכים ונהלים</h1><div className="sub">ספרייה מרכזית לכל העובדים</div></div></div>
      {isAdmin && (
        <details className="card inline" style={{ marginBottom: 14 }}>
          <summary className="spread"><h3>העלאת מסמך</h3><Icon name="plus" /></summary>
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
      {docs.length === 0 && <div className="card empty">עוד לא הועלו מסמכים</div>}
      {cats.map((c) => (
        <div className="card" key={c}>
          <div className="card-title"><h2>{c}</h2></div>
          {docs.filter((d) => d.category === c).map((d) => (
            <div key={d.id} className="list-row">
              <a href={`/api/files/document/${d.id}${viewable(d.mime) ? '?view=1' : ''}`} target={viewable(d.mime) ? '_blank' : undefined} rel="noreferrer" className="row" style={{ gap: 10 }}>
                <span className="avatar" style={{ borderRadius: 8 }}><Icon name="file" size={16} /></span>
                <span><span style={{ fontWeight: 500 }}>{d.title}</span><div className="sub" style={{ fontSize: 12.5 }}>{d.name} · {fileSize(d.size)} · {fmtDate(d.created_at)}</div></span>
              </a>
              <span className="row" style={{ gap: 2 }}>
                <a className="icon-btn" href={`/api/files/document/${d.id}`} aria-label="הורדה"><Icon name="download" size={16} /></a>
                {isAdmin && <form action={deleteDocumentAction}><input type="hidden" name="id" value={d.id} /><Submit className="icon-btn" confirm="למחוק את המסמך?" title="מחיקה"><Icon name="trash" size={16} /></Submit></form>}
              </span>
            </div>
          ))}
        </div>
      ))}
    </>
  );
}
