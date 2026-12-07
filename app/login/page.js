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
