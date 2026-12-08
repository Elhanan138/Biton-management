import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import SettingsTabs from '@/components/SettingsTabs';
import { SearchBox } from '@/components/Filters';
import Flash from '@/components/Flash';
import Icon from '@/components/Icon';

// מרכז ההגדרות: כל קטגוריה בכרטיס אחד ברור, עם חיפוש לפי מילות מפתח
const SECTIONS = [
  { title: 'הארגון', items: [
    { href: '/admin/users', icon: 'user', label: 'עובדים והרשאות', desc: 'הוספת עובדים, הרשאות, תעריף ושעות, קישורי הרשמה', k: 'עובד משתמש הרשאה מנהל סיסמה הזמנה קישור הרשמה תעריף' },
    { href: '/admin/team', icon: 'users', label: 'צוותים ומבנה ארגוני', desc: 'מנהל ישיר, מחלקה ותפקיד לכל עובד', k: 'צוות מנהל ישיר היררכיה מחלקה תפקיד' },
    { href: '/admin/onboarding', icon: 'checklist', label: 'קליטת עובד', desc: 'רשימת השלבים שכל עובד חדש עובר', k: 'קליטה חדש שלבים צ׳קליסט' },
  ] },
  { title: 'שכר ונוכחות', items: [
    { href: '/admin/settings/payroll', icon: 'wallet', label: 'שכר ושעות נוספות', desc: 'מקדמי 125% / 150% ומתי הם מתחילים', k: 'שכר שעות נוספות מקדם 125 150 תקן' },
    { href: '/admin/reports?src=payroll', icon: 'lock', label: 'נעילת חודש לשכר', desc: 'סגירת חודש כדי שלא ישנו בו שעות', k: 'נעילה חודש שכר רואה חשבון' },
  ] },
  { title: 'תקשורת', items: [
    { href: '/admin/notifications', icon: 'bell', label: 'התראות', desc: 'אילו התראות נשלחות, נוסח, מייל ושליחת טסט', k: 'התראה מייל הודעה תזכורת טסט נוסח' },
    { href: '/admin/events', icon: 'calendar', label: 'עדכונים ואירועים', desc: 'הודעות לכל העובדים, אירועים וימי הולדת', k: 'עדכון אירוע הודעה יום הולדת לוח' },
  ] },
  { title: 'מראה ואבטחה', items: [
    { href: '/admin/theme', icon: 'palette', label: 'ערכת נושא ולוגו', desc: 'לוגו, צבעים ושם הארגון', k: 'לוגו צבע עיצוב שם ארגון מראה אייקון' },
    { href: '/admin/audit', icon: 'history', label: 'יומן שינויים', desc: 'מי שינה מה ומתי במערכת', k: 'יומן שינויים היסטוריה אבטחה מעקב' },
  ] },
];

export default async function SettingsHub({ searchParams }) {
  const sp = await searchParams;
  await requireAdmin();
  const term = String(sp.q || '').trim().toLowerCase();
  const match = (i) => !term || `${i.label} ${i.desc} ${i.k}`.toLowerCase().includes(term);
  const sections = SECTIONS.map((s) => ({ ...s, items: s.items.filter(match) })).filter((s) => s.items.length);
  return (
    <>
      <Flash sp={sp} />
      <SettingsTabs active="/admin/settings" />
      <div style={{ maxWidth: 420, marginBottom: 16 }}><SearchBox placeholder="חיפוש הגדרה — למשל: לוגו, שעות נוספות, מייל" /></div>
      {sections.length === 0 && <div className="card empty">לא נמצאה הגדרה מתאימה</div>}
      {sections.map((s) => (
        <section key={s.title} style={{ marginBottom: 18 }}>
          <h2 className="inbox-h">{s.title}</h2>
          <div className="set-grid">
            {s.items.map((i) => (
              <Link key={i.href} href={i.href} className="card set-tile">
                <span className="file-ic" style={{ width: 44, height: 44 }}><Icon name={i.icon} size={20} /></span>
                <span style={{ flex: 1, minWidth: 0 }}><b>{i.label}</b><span className="sub" style={{ display: 'block' }}>{i.desc}</span></span>
                <Icon name="arrowL" size={18} style={{ color: 'var(--muted-fg)', flexShrink: 0 }} />
              </Link>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
