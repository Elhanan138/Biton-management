import Shell from '@/components/Shell';
import { requireUser } from '@/lib/auth';
import { getSettings, deliverDueReminders } from '@/lib/server';
import { one } from '@/lib/db';
import { initials, ROLE_LABEL } from '@/lib/util';
import { logoutAction } from '../actions/auth';
import { clockInAction, clockOutAction } from '../actions/attendance';
import { stopImpersonationAction } from '../actions/impersonate';
import Icon from '@/components/Icon';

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
      (select count(*)::int from shifts where clock_out is null) as live,
      (select count(*)::int from shifts where user_id = $1 and clock_out is null) as mine_open`,
    [me.id, isAdmin]
  );
  const groups = [
    {
      items: [
        { href: '/', label: 'פורטל', icon: 'home' },
        { href: '/attendance', label: 'הנוכחות שלי', icon: 'clock' },
        ...(isAdmin ? [] : [{ href: '/requests', label: 'הבקשות שלי', icon: 'inbox' }]),
        { href: '/tasks', label: 'משימות', icon: 'tasks' },
      ],
    },
    {
      title: 'הארגון',
      items: [
        { href: '/documents', label: 'מסמכים ונהלים', icon: 'folder' },
        { href: '/payslips', label: 'תלושי שכר', icon: 'wallet' },
      ],
    },
  ];
  if (isAdmin) {
    groups.push({
      title: 'ניהול',
      items: [
        { href: '/requests', label: 'בקשות תיקון', icon: 'inbox', count: counts.pending },
        { href: '/admin/reports', label: 'דוחות שעות ושכר', icon: 'chart' },
        { href: '/admin/team', label: 'הצוות שלי', icon: 'users' },
        { href: '/admin/users', label: 'עובדים והרשאות', icon: 'user' },
        ...(me.is_superadmin ? [{ href: '/dev', label: 'פיתוח ושיפורים', icon: 'code' }] : []),
      ],
    });
  }
  const v = s.logo_updated_at ? new Date(s.logo_updated_at).getTime() : 0;
  return (
    <Shell
      user={{ name: me.full_name, initials: initials(me.full_name), roleLabel: me.is_superadmin ? 'מנהל מוצר' : me.job_title || ROLE_LABEL[me.role] }}
      org={s.org_name}
      logoUrl={s.has_logo ? `/api/theme/logo?v=${v}` : null}
      groups={groups}
      unread={counts.unread}
      logoutAction={logoutAction}
      settings={isAdmin ? { href: '/admin/settings', label: 'הגדרות', icon: 'settings', match: ['/admin/notifications', '/admin/theme', '/admin/events', '/admin/onboarding', '/admin/audit'] } : null}
      clockOpen={counts.mine_open > 0}
      clockAction={counts.mine_open > 0 ? clockOutAction : clockInAction}
    >
      {me.impersonator && (
        <form action={stopImpersonationAction} className="imp-bar">
          <Icon name="eye" size={16} /><span>מצב התחזות: את/ה רואה את המערכת כ-<b>{me.full_name}</b> ({ROLE_LABEL[me.role]}) · פעולות נרשמות בשמו</span>
          <button className="btn btn-sm">חזרה לחשבון שלי ({me.impersonator.full_name})</button>
        </form>
      )}
      {children}
    </Shell>
  );
}
