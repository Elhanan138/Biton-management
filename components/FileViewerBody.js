'use client';
import { useEffect, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import Icon from './Icon';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();

const ext = (n) => (String(n).match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
function kindOf(mime, name, type) {
  const m = (mime || type || '').toLowerCase(), e = ext(name);
  if (m.includes('pdf') || e === 'pdf') return 'pdf';
  if (m.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'].includes(e)) return 'image';
  if (m.includes('wordprocessingml') || e === 'docx') return 'docx';
  if (m.includes('spreadsheetml') || e === 'xlsx') return 'xlsx';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  if (m.startsWith('text/') || m.includes('json') || ['txt', 'csv', 'json', 'md', 'log'].includes(e)) return 'text';
  return 'none';
}

export default function FileViewerBody({ src, name, mime }) {
  const [state, setState] = useState({ loading: true });
  const box = useRef(null);
  const [w, setW] = useState(800);
  const [zoom, setZoom] = useState(1);
  const [pages, setPages] = useState(0);

  useEffect(() => {
    let alive = true, url;
    (async () => {
      try {
        const r = await fetch(src);
        if (!r.ok) throw new Error('הקובץ לא נמצא או שאין הרשאה');
        const blob = await r.blob();
        const kind = kindOf(mime, name, blob.type);
        const s = { loading: false, kind, blob };
        if (['image', 'video', 'audio'].includes(kind)) s.url = url = URL.createObjectURL(blob);
        if (kind === 'pdf') s.data = { data: new Uint8Array(await blob.arrayBuffer()) };
        if (kind === 'text') s.text = await blob.text();
        if (kind === 'xlsx') {
          const ExcelJS = (await import('exceljs/dist/exceljs.min.js')).default;
          const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await blob.arrayBuffer());
          s.sheets = wb.worksheets.map((ws) => ({ name: ws.name, rows: Array.from({ length: Math.min(ws.rowCount, 2000) }, (_, i) => {
            const row = ws.getRow(i + 1); return Array.from({ length: Math.min(ws.columnCount, 60) }, (_, j) => { const v = row.getCell(j + 1).text; return v ?? ''; });
          }) }));
          s.sheet = 0;
        }
        if (alive) setState(s);
      } catch (e) { if (alive) setState({ loading: false, error: e.message || 'שגיאה בטעינה' }); }
    })();
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [src, mime, name]);

  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(box.current); return () => ro.disconnect();
  }, [state.kind]);

  useEffect(() => {
    if (state.kind !== 'docx' || !box.current) return;
    import('docx-preview').then(({ renderAsync }) => renderAsync(state.blob, box.current, null, { className: 'docx', inWrapper: true, ignoreLastRenderedPageBreak: true }))
      .catch(() => setState((s) => ({ ...s, kind: 'none' })));
  }, [state.kind, state.blob]);

  if (state.loading) return <div className="fv-msg"><span className="spinner" />טוען מסמך…</div>;
  if (state.error) return <div className="fv-msg"><Icon name="alert" size={28} />{state.error}</div>;
  const { kind } = state;
  if (kind === 'pdf') return (
    <div className="fv-pdf" ref={box}>
      <div className="fv-tools">
        <button className="icon-btn" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} aria-label="הקטנה">−</button>
        <span className="sub" style={{ fontSize: 12.5, minWidth: 44, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
        <button className="icon-btn" onClick={() => setZoom((z) => Math.min(3, z + 0.25))} aria-label="הגדלה">+</button>
        {pages > 0 && <span className="sub" style={{ fontSize: 12.5 }}>{pages} עמודים</span>}
      </div>
      <Document file={state.data} onLoadSuccess={({ numPages }) => setPages(numPages)} loading={<div className="fv-msg"><span className="spinner" />מעבד PDF…</div>}
        error={<div className="fv-msg">לא ניתן להציג את ה-PDF — אפשר להוריד אותו</div>}>
        {Array.from({ length: pages }, (_, i) => <Page key={i} pageNumber={i + 1} width={Math.min(w - 16, 1000) * zoom} className="fv-page" />)}
      </Document>
    </div>
  );
  if (kind === 'image') return <div className="fv-center"><img src={state.url} alt={name} className="fv-img" /></div>;
  if (kind === 'video') return <div className="fv-center"><video src={state.url} controls className="fv-img" /></div>;
  if (kind === 'audio') return <div className="fv-center"><audio src={state.url} controls /></div>;
  if (kind === 'text') return <pre className="fv-text" dir="auto">{state.text}</pre>;
  if (kind === 'docx') return <div className="fv-docx" ref={box} />;
  if (kind === 'xlsx') {
    const sh = state.sheets[state.sheet] || { rows: [] };
    return (
      <div className="fv-xlsx">
        {state.sheets.length > 1 && <nav className="tabs" style={{ margin: 8 }}>{state.sheets.map((x, i) => <a key={i} href="#" className={i === state.sheet ? 'on' : ''} onClick={(e) => { e.preventDefault(); setState((s) => ({ ...s, sheet: i })); }}>{x.name}</a>)}</nav>}
        <div className="table-wrap"><table className="table fv-table"><tbody>{sh.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} dir="auto">{c}</td>)}</tr>)}</tbody></table></div>
      </div>
    );
  }
  return <div className="fv-msg"><Icon name="file" size={32} />אין תצוגה מקדימה לסוג הקובץ הזה<span className="sub">אפשר להוריד אותו בכפתור "הורדה" למעלה</span></div>;
}
