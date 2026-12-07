import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { getSettings } from '@/lib/server';
import { loginAction } from '../actions/auth';
import Submit from '@/components/Submit';

export default async function LoginPage({ searchParams }) {
  const sp = await searchParams;
  if (await getCurrentUser()) redirect('/');
  const c = await one(`select count(*)::int as n from users`);
  if (c.n === 0) redirect('/setup');
  const s = await getSettings();
  const v = s.logo_updated_at ? new Date(s.logo_updated_at).getTime() : 0;
  const Logo = ({ size = 56 }) => (
    <div className="brand-logo" style={{ width: size, height: size, fontSize: size * 0.4, borderRadius: size / 4 }}>
      {s.has_logo ? <img src={`/api/theme/logo?v=${v}`} alt="" /> : s.org_name.trim()[0]}
    </div>
  );
  const Form = ({ btn = 'כניסה' }) => (
    <form action={loginAction} className="stack">
      <div className="field"><label htmlFor="email">אימייל</label>
        <input className="input lg-in" id="email" name="email" type="email" required autoComplete="username" dir="ltr" placeholder="name@company.com" /></div>
      <div className="field"><label htmlFor="password">סיסמה</label>
        <input className="input lg-in" id="password" name="password" type="password" required autoComplete="current-password" dir="ltr" placeholder="••••••••" /></div>
      <Submit className="btn btn-primary btn-lg" style={{ width: '100%' }}>{btn}</Submit>
      <p className="sub" style={{ textAlign: 'center', margin: 0, fontSize: 13 }}>שכחת סיסמה? פנה למנהל המערכת</p>
    </form>
  );
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: 'numeric', hour12: false }).format(new Date()));
  const greet = hour < 5 ? 'לילה טוב' : hour < 12 ? 'בוקר טוב' : hour < 17 ? 'צהריים טובים' : hour < 21 ? 'ערב טוב' : 'לילה טוב';

  // מסך מפוצל: פאנל מותג (שם, לוגו וצבעי ערכת הנושא מההגדרות) + טופס; בנייד — כותרת מותג וכרטיס טופס עולה עליה
  return (
    <div className="lg1">
      <aside className="lg1-brand">
        <div className="row lg1-org" style={{ gap: 12 }}><Logo size={44} /><b>{s.org_name}</b></div>
        <div>
          <h1>כל העבודה שלך,<br />במקום אחד.</h1>
          <ul>
            <li><span>⏱</span>כניסה ויציאה ממשמרת בלחיצה</li>
            <li><span>✓</span>משימות, רשימות משותפות ותזכורות</li>
            <li><span>📄</span>תלושי שכר, מסמכים ונהלים</li>
          </ul>
        </div>
        <div className="lg1-copy">© {new Date().getFullYear()} {s.org_name}</div>
      </aside>
      <main className="lg1-form">
        <div className="lg1-card">
          <h2 style={{ fontSize: 26, margin: '0 0 4px' }}>{greet} 👋</h2>
          <div className="sub" style={{ marginBottom: 24 }}>התחברו כדי להמשיך · {s.org_name}</div>
          <Form />
        </div>
      </main>
    </div>
  );

}
