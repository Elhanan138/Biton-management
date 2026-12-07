import { redirect } from 'next/navigation';
import Link from 'next/link';
import { one } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { getSettings } from '@/lib/server';
import { joinAction } from '@/app/actions/invites';
import Submit from '@/components/Submit';

// עמוד הרשמה מקישור הזמנה — באותו עיצוב של עמוד הכניסה
export default async function JoinPage({ params }) {
  const { token } = await params;
  if (await getCurrentUser()) redirect('/');
  const s = await getSettings();
  const v = s.logo_updated_at ? new Date(s.logo_updated_at).getTime() : 0;
  const inv = await one(`select role from invites where token = $1 and not revoked and expires_at > now() and uses < max_uses`, [token]);
  const Logo = ({ size }) => (
    <div className="brand-logo" style={{ width: size, height: size, fontSize: size * 0.4, borderRadius: size / 4 }}>
      {s.has_logo ? <img src={`/api/theme/logo?v=${v}`} alt="" /> : s.org_name.trim()[0]}
    </div>
  );
  return (
    <div className="lg1">
      <aside className="lg1-brand">
        <div className="row lg1-org" style={{ gap: 12 }}><Logo size={44} /><b>{s.org_name}</b></div>
        <div>
          <h1>הוזמנת להצטרף<br />ל{s.org_name}.</h1>
          <ul>
            {inv?.role === 'admin' && <li><span>🛡</span>הרשאת מנהל מערכת</li>}
            <li><span>⏱</span>נוכחות, משימות ומסמכים במקום אחד</li>
            <li><span>✓</span>ההרשמה לוקחת פחות מדקה</li>
          </ul>
        </div>
        <div className="lg1-copy">© {new Date().getFullYear()} {s.org_name}</div>
      </aside>
      <main className="lg1-form">
        <div className="lg1-card">
          {!inv ? (
            <>
              <h2 style={{ fontSize: 24, margin: '0 0 8px' }}>הקישור אינו בתוקף</h2>
              <p className="sub">ייתכן שפג תוקפו, שכבר נוצל או שבוטל. בקשו מהמנהל קישור חדש.</p>
              <Link href="/login" className="btn btn-primary btn-lg" style={{ width: '100%' }}>לעמוד הכניסה</Link>
            </>
          ) : (
            <>
              <h2 style={{ fontSize: 26, margin: '0 0 4px' }}>יצירת חשבון</h2>
              <div className="sub" style={{ marginBottom: 20 }}>{inv.role === 'admin' ? 'הרשמה כמנהל/ת מערכת' : 'הרשמה כעובד/ת'} · {s.org_name}</div>
              <form action={joinAction} className="stack">
                <input type="hidden" name="token" value={token} />
                <div className="field"><label htmlFor="full_name">שם מלא</label><input className="input lg-in" id="full_name" name="full_name" required autoComplete="name" /></div>
                <div className="field"><label htmlFor="email">אימייל</label><input className="input lg-in" id="email" name="email" type="email" required autoComplete="email" dir="ltr" placeholder="name@company.com" /></div>
                <div className="field"><label htmlFor="phone">טלפון (לא חובה)</label><input className="input lg-in" id="phone" name="phone" type="tel" autoComplete="tel" dir="ltr" /></div>
                <div className="field"><label htmlFor="password">סיסמה (8 תווים לפחות)</label><input className="input lg-in" id="password" name="password" type="password" minLength={8} required autoComplete="new-password" dir="ltr" /></div>
                <Submit className="btn btn-primary btn-lg" style={{ width: '100%' }}>הרשמה וכניסה</Submit>
                <p className="sub" style={{ textAlign: 'center', margin: 0, fontSize: 13 }}>כבר יש לך חשבון? <Link href="/login" style={{ color: 'var(--primary)' }}>כניסה</Link></p>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
