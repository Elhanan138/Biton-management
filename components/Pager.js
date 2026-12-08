import Link from 'next/link';
import Icon from './Icon';

// ניווט בין עמודים: "מציג 1–15 מתוך 48" + הקודם/הבא + מספרי עמודים
// path: נתיב העמוד · params: הפרמטרים הנוכחיים (searchParams) · name: שם הפרמטר (ברירת מחדל page)
export default function Pager({ p, path, params = {}, name = 'page', unit = 'שורות' }) {
  if (!p || p.pages <= 1) return null;
  const href = (n) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && !['msg', 'err', name].includes(k)) u.set(k, String(v));
    if (n > 1) u.set(name, String(n));
    const s = u.toString();
    return s ? `${path}?${s}` : path;
  };
  const from = (p.page - 1) * p.size + 1, to = Math.min(p.total, p.page * p.size);
  let lo = Math.max(1, p.page - 2), hi = Math.min(p.pages, lo + 4); lo = Math.max(1, hi - 4);
  const nums = []; for (let i = lo; i <= hi; i++) nums.push(i);
  return (
    <nav className="pager" aria-label="מעבר בין עמודים">
      <span className="sub">מציג {from}–{to} מתוך {p.total} {unit}</span>
      <span className="pager-btns">
        {p.page > 1 ? <Link href={href(p.page - 1)} scroll={false} className="btn btn-sm"><Icon name="arrowR" size={15} />הקודם</Link> : <span className="btn btn-sm" aria-disabled="true"><Icon name="arrowR" size={15} />הקודם</span>}
        {nums.map((n) => <Link key={n} href={href(n)} scroll={false} className={`pager-n ${n === p.page ? 'on' : ''}`} aria-current={n === p.page ? 'page' : undefined}>{n}</Link>)}
        {p.page < p.pages ? <Link href={href(p.page + 1)} scroll={false} className="btn btn-sm">הבא<Icon name="arrowL" size={15} /></Link> : <span className="btn btn-sm" aria-disabled="true">הבא<Icon name="arrowL" size={15} /></span>}
      </span>
    </nav>
  );
}
