'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import Icon from './Icon';

function isActive(path, href, match = []) {
  return [href, ...match].some((h) => (h === '/' ? path === '/' : path === h || path.startsWith(h + '/')));
}

export default function Shell({ user, org, logoUrl, groups, unread, children, logoutAction }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const initial = (org || 'פ').trim()[0];
  const bottom = [
    { href: '/', label: 'בית', icon: 'home' },
    { href: '/attendance', label: 'נוכחות', icon: 'clock' },
    { href: '/tasks', label: 'משימות', icon: 'tasks' },
    { href: '/documents', label: 'מסמכים', icon: 'folder' },
  ];
  return (
    <div className={`shell${open ? ' open' : ''}`}>
      <div className="drawer-backdrop" onClick={() => setOpen(false)} />
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-logo">{logoUrl ? <img src={logoUrl} alt="" /> : initial}</div>
          <div className="head" style={{ fontSize: 15 }}>{org}</div>
        </div>
        <nav className="nav">
          {groups.map((g) => (
            <div key={g.title || 'main'}>
              {g.title && <div className="nav-group">{g.title}</div>}
              {g.items.map((it) => (
                <Link key={it.href} href={it.href} className={isActive(path, it.href, it.match) ? 'active' : ''}>
                  <Icon name={it.icon} />
                  <span style={{ flex: 1 }}>{it.label}</span>
                  {it.count > 0 && <span className="chip chip-danger" style={{ padding: '0 7px' }}>{it.count}</span>}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="main">
        <header className="topbar">
          <div className="row" style={{ gap: 6 }}>
            <button className="icon-btn menu-toggle" onClick={() => setOpen(true)} aria-label="תפריט"><Icon name="menu" size={20} /></button>
            <Link href="/profile" className="row" style={{ gap: 8 }}>
              <span className="avatar">{user.initials}</span>
              <span style={{ lineHeight: 1.2 }}>
                <span style={{ display: 'block', fontWeight: 500, fontSize: 14 }}>{user.name}</span>
                <span className="sub" style={{ fontSize: 12 }}>{user.roleLabel}</span>
              </span>
            </Link>
          </div>
          <div className="row" style={{ gap: 4 }}>
            <Link href="/notifications" className="icon-btn" aria-label="התראות">
              <Icon name="bell" size={20} />
              {unread > 0 && <span className="badge-count">{unread > 99 ? '99+' : unread}</span>}
            </Link>
            <form action={logoutAction}>
              <button className="icon-btn" aria-label="יציאה מהמערכת" title="יציאה מהמערכת"><Icon name="logout" size={20} /></button>
            </form>
          </div>
        </header>
        <main className="content">{children}</main>
      </div>
      <nav className="bottomnav">
        {bottom.map((it) => (
          <Link key={it.href} href={it.href} className={isActive(path, it.href, it.match) ? 'active' : ''}>
            <Icon name={it.icon} size={21} />{it.label}
          </Link>
        ))}
        <a href="#" onClick={(e) => { e.preventDefault(); setOpen(true); }}><Icon name="more" size={21} />עוד</a>
      </nav>
    </div>
  );
}
