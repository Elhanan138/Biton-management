import Shell from '@/components/Shell';
import { requireUser } from '@/lib/auth';
import { getSettings, deliverDueReminders } from '@/lib/server';
import { one } from '@/lib/db';
import { initials, ROLE_LABEL } from '@/lib/util';
import { logoutAction } from '../actions/auth';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }) {
  const me = await requireUser();
  const s = await getSettings();
  await deliverDueReminders().catch(() => 0);
  const isAdmin = me.role === 'admin';
  const counts = await one(
    `select
      (select count(*)::int from notifications where user_id = $1 and read_at is null) as unread,
      (select count(*)::int from correction_requests where status = 'pending' and ($2 or user_id = $1)) as pending,
      (select count(*)::int from shifts where clock_out is null) as live`,
    [me.id, isAdmin]
  );
  const groups = [
    {
      items: [
        { href: '/', label: 'בית', icon: 'home' },
        { href: '/attendance', label: 'הנוכחות שלי', icon: 'clock' },
        { href: '/requests', label: isAdmin ? 'בקשות תיקון' : 'הבקשות שלי', icon: 'inbox', count: isAdmin ? counts.pending : 0 },
        { href: '/tasks', label: 'משימות', icon: 'tasks' },
      ],
    },
    {
      title: 'הארגון',
      items: [
        { href: '/documents', label: 'מסמכים ונהלים', icon: 'folder' },
        { href: '/payslips', label: 'תלושי שכר', icon: 'wallet' },
        { href: '/events', label: 'ימי הולדת ואירועים', icon: 'cake' },
        { href: '/onboarding', label: 'קליטת עובד', icon: 'checklist' },
      ],
    },
  ];
  if (isAdmin) {
    groups.push({
      title: 'ניהול',
      items: [
        { href: '/admin/live', label: 'מי במשמרת עכשיו', icon: 'live', count: 0 },
        { href: '/admin/reports', label: 'דוחות שעות ושכר', icon: 'chart' },
        { href: '/admin/team', label: 'הצוות שלי', icon: 'users' },
        { href: '/admin/users', label: 'עובדים והרשאות', icon: 'user' },
        { href: '/admin/theme', label: 'ערכת נושא', icon: 'palette' },
        { href: '/admin/settings', label: 'הגדרות שכר', icon: 'settings' },
        { href: '/admin/audit', label: 'יומן שינויים', icon: 'history' },
      ],
    });
  }
  const v = s.logo_updated_at ? new Date(s.logo_updated_at).getTime() : 0;
  return (
    <Shell
      user={{ name: me.full_name, initials: initials(me.full_name), roleLabel: me.job_title || ROLE_LABEL[me.role] }}
      org={s.org_name}
      logoUrl={s.has_logo ? `/api/theme/logo?v=${v}` : null}
      groups={groups}
      unread={counts.unread}
      logoutAction={logoutAction}
    >
      {children}
    </Shell>
  );
}
