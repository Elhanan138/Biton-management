import Link from 'next/link';
import Icon from './Icon';

// ניווט בין תתי-עמודים (כמו בפרויקט ב-Blossom PM): לשוניות במחשב, תפריט נפתח עם אייקונים ו-✓ בנייד
export default function SubNav({ items, active, label }) {
  const cur = items.find((i) => i.href === active) || items[0];
  return (
    <>
      <nav className="tabs subnav-tabs" aria-label={label}>
        {items.map((i) => <Link key={i.href} href={i.href} className={i.href === cur.href ? 'on' : ''}><Icon name={i.icon} size={14} />{i.label}</Link>)}
      </nav>
      <details className="subnav-dd">
        <summary aria-label={label}><Icon name={cur.icon} size={18} className="ic" /><b>{cur.label}</b><Icon name="chevron" size={16} className="chev" /></summary>
        <div className="subnav-menu">
          {items.map((i) => (
            <Link key={i.href} href={i.href} className={i.href === cur.href ? 'on' : ''}>
              <Icon name={i.icon} size={18} />{i.label}{i.href === cur.href && <Icon name="check" size={16} className="ok" />}
            </Link>
          ))}
        </div>
      </details>
    </>
  );
}
