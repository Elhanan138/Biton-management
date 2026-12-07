import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { requireAdmin } from '@/lib/auth';
import { one } from '@/lib/db';
import { currentMonth } from '@/lib/util';
import { updateUserAction, resetPasswordAction } from '@/app/actions/admin';
import UserForm from '@/components/UserForm';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';
import Icon from '@/components/Icon';

export default async function EditUserPage({ params, searchParams }) {
  const { id } = await params;
  const sp = await searchParams;
  await requireAdmin();
  const u = await one(`select * from users where id = $1`, [Number(id) || 0]);
  if (!u) notFound();
  let flash = null;
  try {
    const raw = (await cookies()).get('pw_flash')?.value;
    const f = raw ? JSON.parse(raw) : null;
    if (f && f.u === u.id) flash = f;
  } catch { /* ignore */ }
  return (
    <>
      <Flash sp={sp} />
      {flash && (
        <div className="alert alert-ok">
          סיסמה זמנית: <b dir="ltr" style={{ fontFamily: 'monospace', fontSize: 16 }}>{flash.p}</b>
          {flash.m ? ' · נשלחה לעובד במייל' : ' · העבר אותה לעובד (תוצג פעם אחת בלבד)'}
        </div>
      )}
      <div className="page-head">
        <div>
          <Link href="/admin/users" className="sub row" style={{ gap: 4 }}><Icon name="arrowR" size={14} />עובדים</Link>
          <h1 style={{ marginTop: 4 }}>{u.full_name}</h1>
        </div>
        <div className="row">
          <Link className="btn btn-sm" href={`/attendance?user=${u.id}&month=${currentMonth()}`}><Icon name="clock" size={15} />נוכחות</Link>
          <Link className="btn btn-sm" href={`/tasks?who=${u.id}`}><Icon name="tasks" size={15} />משימות</Link>
        </div>
      </div>
      <UserForm user={u} action={updateUserAction} />
      <div className="card" style={{ marginTop: 14 }}>
        <div className="card-title"><h2>איפוס סיסמה</h2></div>
        <form action={resetPasswordAction} className="row">
          <input type="hidden" name="id" value={u.id} />
          <input className="input" name="password" dir="ltr" placeholder="ריק = תיווצר אוטומטית" minLength={8} style={{ maxWidth: 240 }} autoComplete="new-password" />
          <label className="check"><input type="checkbox" name="send" />שליחה במייל</label>
          <Submit className="btn" confirm="לאפס את הסיסמה? העובד ינותק מכל המכשירים"><Icon name="lock" size={15} />איפוס</Submit>
        </form>
      </div>
    </>
  );
}
