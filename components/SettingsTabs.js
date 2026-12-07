import Link from 'next/link';

// לשוניות "הגדרות" לאדמין — מרכזות את כל עמודי ההגדרה במקום אחד
const TABS = [
  ['/admin/settings', 'שכר ושעות נוספות'],
  ['/admin/events', 'עדכונים ואירועים'],
  ['/admin/onboarding', 'קליטת עובד'],
  ['/admin/theme', 'ערכת נושא'],
  ['/admin/audit', 'יומן שינויים'],
];
export default function SettingsTabs({ active }) {
  return (
    <div className="settings-head">
      <h1>הגדרות <span className="chip chip-primary" style={{ verticalAlign: 'middle' }}>אדמין</span></h1>
      <nav className="tabs" aria-label="הגדרות">
        {TABS.map(([href, label]) => <Link key={href} href={href} className={href === active ? 'on' : ''}>{label}</Link>)}
      </nav>
    </div>
  );
}
