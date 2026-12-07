import { requireAdmin } from '@/lib/auth';
import { getSettings } from '@/lib/server';
import { saveThemeAction, resetThemeAction } from '@/app/actions/admin';
import ThemeEditor from '@/components/ThemeEditor';
import Flash from '@/components/Flash';

export default async function ThemePage({ searchParams }) {
  const sp = await searchParams;
  await requireAdmin();
  const s = await getSettings();
  const v = s.logo_updated_at ? new Date(s.logo_updated_at).getTime() : 0;
  return (
    <>
      <Flash sp={sp} />
      <div className="page-head"><div><h1>ערכת נושא <span className="chip chip-primary" style={{ verticalAlign: 'middle' }}>אדמין</span></h1>
        <div className="sub">לוגו, שם וצבעים — חלים על כל המערכת</div></div></div>
      <ThemeEditor
        key={`${s.primary_h}-${s.primary_s}-${s.primary_l}-${v}`}
        initial={{ h: s.primary_h, s: s.primary_s, l: s.primary_l }}
        orgName={s.org_name}
        logoUrl={s.has_logo ? `/api/theme/logo?v=${v}` : null}
        action={saveThemeAction}
        resetAction={resetThemeAction}
      />
    </>
  );
}
