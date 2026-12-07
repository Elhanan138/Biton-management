import { redirect } from 'next/navigation';
import { one } from '@/lib/db';
import { setupAction } from '../actions/auth';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';

export default async function SetupPage({ searchParams }) {
  const sp = await searchParams;
  const c = await one(`select count(*)::int as n from users`);
  if (c.n > 0) redirect('/login');
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="card" style={{ width: '100%', maxWidth: 420, padding: 28 }}>
        <h1 style={{ marginBottom: 4 }}>הקמת הפורטל</h1>
        <p className="sub" style={{ marginTop: 0 }}>יצירת מנהל המערכת הראשון. העמוד נסגר אוטומטית אחרי ההקמה.</p>
        <Flash sp={sp} />
        <form action={setupAction} className="stack">
          <div className="field"><label>שם הארגון</label><input className="input" name="org_name" placeholder="הפורטל הארגוני" /></div>
          <div className="field"><label>שם מלא</label><input className="input" name="full_name" required /></div>
          <div className="field"><label>אימייל</label><input className="input" name="email" type="email" required dir="ltr" /></div>
          <div className="field"><label>סיסמה (8 תווים לפחות)</label><input className="input" name="password" type="password" minLength={8} required dir="ltr" /></div>
          <Submit className="btn btn-primary btn-lg" style={{ width: '100%' }}>יצירת מנהל וכניסה</Submit>
        </form>
      </div>
    </div>
  );
}
