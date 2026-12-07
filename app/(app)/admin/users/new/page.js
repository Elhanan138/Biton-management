import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { createUserAction } from '@/app/actions/admin';
import UserForm from '@/components/UserForm';
import Flash from '@/components/Flash';
import Icon from '@/components/Icon';

export default async function NewUserPage({ searchParams }) {
  const sp = await searchParams;
  await requireAdmin();
  return (
    <>
      <Flash sp={sp} />
      <div className="page-head"><div>
        <Link href="/admin/users" className="sub row" style={{ gap: 4 }}><Icon name="arrowR" size={14} />עובדים</Link>
        <h1 style={{ marginTop: 4 }}>עובד חדש</h1></div></div>
      <UserForm action={createUserAction} isNew />
    </>
  );
}
