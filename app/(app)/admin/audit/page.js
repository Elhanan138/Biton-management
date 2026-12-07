import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { q } from '@/lib/db';
import { fmtDateTime } from '@/lib/util';

const ACTIONS = {
  login: 'התחברות', clock_in: 'כניסה למשמרת', clock_out: 'יציאה ממשמרת', request_correction: 'בקשת תיקון', cancel_request: 'ביטול בקשה',
  approve_correction: 'אישור תיקון', reject_correction: 'דחיית תיקון', admin_edit: 'עריכת מנהל', admin_create: 'הוספת מנהל', admin_delete: 'מחיקת מנהל',
  create: 'יצירה', update: 'עדכון', delete: 'מחיקה', comment: 'תגובה', delete_comment: 'מחיקת תגובה', attach: 'צירוף קובץ', delete_attachment: 'מחיקת קובץ',
  upload: 'העלאה', download: 'הורדה', reset_password: 'איפוס סיסמה', change_password: 'שינוי סיסמה', check: 'סימון', uncheck: 'ביטול סימון', reset: 'איפוס',
};
const ENTITIES = {
  shift: 'משמרת', correction_request: 'בקשת תיקון', user: 'עובד', task: 'משימה', topic: 'רשימה', document: 'מסמך', payslip: 'תלוש',
  event: 'אירוע', onboarding: 'קליטה', onboarding_item: 'פריט קליטה', theme: 'ערכת נושא', settings: 'הגדרות',
};
const KEY = { clock_in: 'כניסה', clock_out: 'יציאה', note: 'הערה', status: 'סטטוס', title: 'כותרת', assignee_id: 'אחראי', due_date: 'יעד', hourly_rate: 'תעריף', daily_hours: 'תקן יומי', role: 'הרשאה', active: 'פעיל' };

function fmtVal(k, v) {
  if (v == null) return '—';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return fmtDateTime(v);
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}
function diff(before, after) {
  const keys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])];
  return keys
    .filter((k) => JSON.stringify(before?.[k]) !== JSON.stringify(after?.[k]))
    .slice(0, 6)
    .map((k) => `${KEY[k] || k}: ${before ? fmtVal(k, before[k]) + ' ← ' : ''}${after ? fmtVal(k, after[k]) : 'נמחק'}`);
}

export default async function AuditPage({ searchParams }) {
  const sp = await searchParams;
  await requireAdmin();
  const page = Math.max(1, Number(sp.page) || 1);
  const entity = ENTITIES[sp.entity] ? sp.entity : null;
  const rows = await q(
    `select a.*, u.full_name from audit_log a left join users u on u.id = a.actor_id
     where ($1::text is null or a.entity = $1) and a.action <> 'login'
     order by a.created_at desc limit 50 offset $2`,
    [entity, (page - 1) * 50]
  );
  return (
    <>
      <div className="page-head"><div><h1>יומן שינויים <span className="chip chip-primary" style={{ verticalAlign: 'middle' }}>אדמין</span></h1>
        <div className="sub">כל פעולה במערכת — מי, מה ומתי, כולל ערך לפני ואחרי</div></div>
        <form className="row" style={{ gap: 6 }}>
          <select className="input" name="entity" defaultValue={entity || ''} style={{ width: 160 }}>
            <option value="">הכל</option>{Object.entries(ENTITIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select><button className="btn btn-sm">סינון</button>
        </form>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>מתי</th><th>מי</th><th>פעולה</th><th>פרטים</th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={4} className="empty">אין רשומות</td></tr>}
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(r.created_at)}</td>
                  <td>{r.full_name || 'מערכת'}</td>
                  <td><span className="chip">{ACTIONS[r.action] || r.action}</span> <span className="sub">{ENTITIES[r.entity] || r.entity} #{r.entity_id}</span></td>
                  <td className="sub" style={{ fontSize: 12.5 }}>{diff(r.before, r.after).map((l, i) => <div key={i}>{l}</div>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
          {page > 1 && <Link className="btn btn-sm" href={`/admin/audit?page=${page - 1}${entity ? `&entity=${entity}` : ''}`}>חדשים יותר</Link>}
          {rows.length === 50 && <Link className="btn btn-sm" href={`/admin/audit?page=${page + 1}${entity ? `&entity=${entity}` : ''}`}>ישנים יותר</Link>}
        </div>
      </div>
    </>
  );
}
