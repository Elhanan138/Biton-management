import SubNav from './SubNav';

// תתי-עמודים של "הגדרות" לאדמין
export const TABS = [
  { href: '/admin/settings', label: 'כל ההגדרות', icon: 'settings' },
  { href: '/admin/settings/payroll', label: 'שכר ושעות נוספות', icon: 'wallet' },
  { href: '/admin/notifications', label: 'התראות', icon: 'bell' },
  { href: '/admin/events', label: 'עדכונים ואירועים', icon: 'calendar' },
  { href: '/admin/onboarding', label: 'קליטת עובד', icon: 'checklist' },
  { href: '/admin/theme', label: 'ערכת נושא', icon: 'palette' },
  { href: '/admin/audit', label: 'יומן שינויים', icon: 'history' },
];
export default function SettingsTabs({ active }) {
  return (
    <div className="settings-head">
      <h1>הגדרות <span className="chip chip-primary" style={{ verticalAlign: 'middle' }}>אדמין</span></h1>
      <SubNav items={TABS} active={active} label="הגדרות" />
    </div>
  );
}
