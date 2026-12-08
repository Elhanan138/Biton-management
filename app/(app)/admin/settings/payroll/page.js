import { requireAdmin } from '@/lib/auth';
import SettingsTabs from '@/components/SettingsTabs';
import { getSettings } from '@/lib/server';
import { saveSettingsAction } from '@/app/actions/admin';
import Flash from '@/components/Flash';
import Submit from '@/components/Submit';

export default async function SettingsPage({ searchParams }) {
  const sp = await searchParams;
  await requireAdmin();
  const s = await getSettings();
  return (
    <>
      <Flash sp={sp} />
      <SettingsTabs active="/admin/settings/payroll" />
      <div className="page-head"><div>
        <div className="sub">חישוב שעות נוספות בדוח החודשי. תקן השעות היומי מוגדר לכל עובד בכרטיס שלו.</div></div></div>
      <form action={saveSettingsAction} className="card">
        <div className="form-grid">
          <div className="field"><label>שעות נוספות בדרגה ראשונה (שעות)</label><input className="input" type="number" step="0.5" min="0" max="12" name="ot1_hours" defaultValue={Number(s.ot1_hours)} /></div>
          <div className="field"><label>מקדם דרגה ראשונה</label><input className="input" type="number" step="0.05" min="1" max="3" name="ot1_rate" defaultValue={Number(s.ot1_rate)} /></div>
          <div className="field"><label>מקדם מעבר לכך</label><input className="input" type="number" step="0.05" min="1" max="3" name="ot2_rate" defaultValue={Number(s.ot2_rate)} /></div>
        </div>
        <p className="sub">ברירת מחדל לפי חוק שעות עבודה ומנוחה: 125% לשעתיים הראשונות מעל התקן, 150% מעבר לכך. אזור הזמן של כל הדוחות: שעון ישראל.</p>
        <Submit>שמירה</Submit>
      </form>
    </>
  );
}
