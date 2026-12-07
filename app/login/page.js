import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { getSettings } from '@/lib/server';
import { loginAction } from '../actions/auth';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';

export default async function LoginPage({ searchParams }) {
  const sp = await searchParams;
  if (await getCurrentUser()) redirect('/');
  const c = await one(`select count(*)::int as n from users`);
  if (c.n === 0) redirect('/setup');
  const s = await getSettings();
  const v = s.logo_updated_at ? new Date(s.logo_updated_at).getTime() : 0;
  const ui = ['1', '2', '3'].includes(sp.ui) ? sp.ui : '';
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

  // עיצוב 1: מסך מפוצל — פאנל מותג + טופס
  if (ui === '1') return (
    <div className="lg1">
      <aside className="lg1-brand">
        <div className="row" style={{ gap: 12 }}><Logo size={44} /><b style={{ fontSize: 18 }}>{s.org_name}</b></div>
        <div>
          <h1>כל העבודה שלך,<br />במקום אחד.</h1>
          <ul>
            <li><span>⏱</span>כניסה ויציאה ממשמרת בלחיצה</li>
            <li><span>✓</span>משימות, רשימות משותפות ותזכורות</li>
            <li><span>📄</span>תלושי שכר, מסמכים ונהלים</li>
          </ul>
        </div>
        <div className="sub" style={{ color: 'inherit', opacity: 0.7, fontSize: 13 }}>© {new Date().getFullYear()} {s.org_name}</div>
      </aside>
      <main className="lg1-form">
        <div style={{ width: '100%', maxWidth: 360 }}>
          <h2 style={{ fontSize: 26, margin: '0 0 4px' }}>{greet} 👋</h2>
          <div className="sub" style={{ marginBottom: 24 }}>התחברו כדי להמשיך לפורטל</div>
          <Form />
        </div>
      </main>
    </div>
  );

  // עיצוב 2: זכוכית על רקע צבעוני
  if (ui === '2') return (
    <div className="lg2">
      <span className="blob b1" /><span className="blob b2" /><span className="blob b3" />
      <div className="lg2-card">
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <div style={{ display: 'inline-block', marginBottom: 12 }}><Logo size={60} /></div>
          <h1 style={{ margin: 0 }}>{s.org_name}</h1>
          <div className="sub">ברוכים הבאים לפורטל הארגוני</div>
        </div>
        <Form btn="התחברות" />
      </div>
    </div>
  );

  // עיצוב 3: מינימליסטי עם שעון ותאריך
  if (ui === '3') {
    const now = new Date();
    const time = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
    const date = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', weekday: 'long', day: 'numeric', month: 'long' }).format(now);
    return (
      <div className="lg3">
        <header className="row" style={{ gap: 10 }}><Logo size={36} /><b>{s.org_name}</b></header>
        <main>
          <div className="lg3-time">{time}</div>
          <div className="sub" style={{ fontSize: 16, marginBottom: 6 }}>{date}</div>
          <h1 style={{ fontSize: 22, margin: '0 0 26px', fontWeight: 600 }}>{greet}, מוכנים להתחיל?</h1>
          <div className="lg3-box"><Form btn="כניסה לפורטל" /></div>
        </main>
        <footer className="sub" style={{ fontSize: 12.5 }}>פורטל עובדים · נוכחות · משימות · מסמכים</footer>
      </div>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="card" style={{ width: '100%', maxWidth: 380, padding: 28 }}>
        <div style={{ textAlign: 'center', marginBottom: 20 }}>
          <div className="brand-logo" style={{ width: 56, height: 56, margin: '0 auto 12px', fontSize: 22, borderRadius: 14 }}>
            {s.has_logo ? <img src={`/api/theme/logo?v=${v}`} alt="" /> : s.org_name.trim()[0]}
          </div>
          <h1>{s.org_name}</h1>
          <div className="sub">כניסה לפורטל</div>
        </div>
        <Flash sp={sp} />
        <form action={loginAction} className="stack">
          <div className="field"><label htmlFor="email">אימייל</label>
            <input className="input" id="email" name="email" type="email" required autoComplete="username" dir="ltr" /></div>
          <div className="field"><label htmlFor="password">סיסמה</label>
            <input className="input" id="password" name="password" type="password" required autoComplete="current-password" dir="ltr" /></div>
          <Submit className="btn btn-primary btn-lg" style={{ width: '100%' }}>כניסה</Submit>
        </form>
        <p className="sub" style={{ textAlign: 'center', marginTop: 16, marginBottom: 0 }}>שכחת סיסמה? פנה למנהל המערכת</p>
      </div>
    </div>
  );
}
