// קטלוג כל ההתראות במערכת — מקור אמת אחד לעמוד ההגדרות ולשליחה
export const CATS = { tasks: 'משימות', attendance: 'נוכחות ושכר', org: 'ארגון', custom: 'מותאמות אישית' };

// התראות מובנות: נשלחות מתוך פעולות במערכת. ניתן לכבות, לשנות נוסח ולהדליק/לכבות מייל
export const BUILTIN = [
  { key: 'task_assigned', cat: 'tasks', icon: 'tasks', label: 'משימה הוקצתה לי', to: 'האחראי החדש', when: 'כשמשימה נוצרת או מועברת אליו',
    vars: { משימה: 'הזמנת ציוד', שולח: 'דנה כהן', רשימה: 'תפעול' }, title: 'משימה הוקצתה לך: {משימה}', body: 'ע״י {שולח}', email: true },
  { key: 'task_mention', cat: 'tasks', icon: 'user', label: 'תיוג בתגובה', to: 'מי שתויג ב-@', when: 'כשמתייגים אותו בתגובה',
    vars: { משימה: 'הזמנת ציוד', שולח: 'דנה כהן', תגובה: '@יוסי תבדוק בבקשה' }, title: '{שולח} תייג אותך: {משימה}', body: '{תגובה}', email: true },
  { key: 'task_comment', cat: 'tasks', icon: 'send', label: 'תגובה חדשה', to: 'יוצר המשימה והאחראי', when: 'כשמישהו אחר מגיב במשימה',
    vars: { משימה: 'הזמנת ציוד', שולח: 'דנה כהן', תגובה: 'הזמנתי, יגיע ביום ג׳' }, title: 'תגובה חדשה: {משימה}', body: '{שולח}: {תגובה}', email: false },
  { key: 'task_status', cat: 'tasks', icon: 'check', label: 'שינוי סטטוס', to: 'יוצר המשימה והאחראי', when: 'כשמישהו אחר משנה סטטוס',
    vars: { משימה: 'הזמנת ציוד', סטטוס: 'הושלם', שולח: 'דנה כהן' }, title: '{משימה} — {סטטוס}', body: '{שולח} עדכן את הסטטוס', email: false },
  { key: 'task_reminder', cat: 'tasks', icon: 'clock', label: 'תזכורת משימה', to: 'מי שקבע את התזכורת', when: 'בזמן שנקבע בתזכורת',
    vars: { משימה: 'הזמנת ציוד', הערה: 'לבדוק מול הספק' }, title: '⏰ תזכורת: {משימה}', body: '{הערה}', email: true },
  { key: 'list_shared', cat: 'tasks', icon: 'share', label: 'שיתוף רשימת משימות', to: 'המשתמשים ששותפו', when: 'כשמשתפים איתם רשימה',
    vars: { רשימה: 'תפעול', שולח: 'דנה כהן' }, title: '{שולח} שיתף איתך את הרשימה "{רשימה}"', body: 'אפשר לצפות ולערוך את המשימות ברשימה', email: true },
  { key: 'corr_request', cat: 'attendance', icon: 'inbox', label: 'בקשת תיקון שעות חדשה', to: 'מנהלי המערכת', when: 'כשעובד שולח בקשת תיקון',
    vars: { עובד: 'יוסי לוי', סוג: 'תיקון משמרת', מועד: '07/12 08:00 – 07/12 16:00', סיבה: 'שכחתי להחתים' }, title: 'בקשת תיקון שעות מ{עובד}', body: '{סוג}: {מועד}\nסיבה: {סיבה}', email: true },
  { key: 'corr_decision', cat: 'attendance', icon: 'inbox', label: 'החלטה על בקשת תיקון', to: 'העובד שביקש', when: 'כשמנהל מאשר או דוחה',
    vars: { החלטה: 'אושרה', מועד: '07/12 08:00 – 07/12 16:00', הערה: 'אושר' }, title: 'בקשת תיקון השעות {החלטה}', body: '{מועד}\n{הערה}', email: true },
  { key: 'shift_edited', cat: 'attendance', icon: 'clock', label: 'מנהל עדכן משמרת', to: 'העובד', when: 'כשמנהל עורך או מוסיף משמרת לעובד',
    vars: { מועד: '07/12 08:00 – 16:00' }, title: 'המנהל עדכן את דיווח השעות שלך', body: '{מועד}', email: false },
  { key: 'payslip', cat: 'attendance', icon: 'wallet', label: 'תלוש שכר זמין', to: 'העובד', when: 'כשמועלה תלוש חדש',
    vars: { חודש: 'נובמבר 2026' }, title: 'תלוש שכר {חודש} זמין', body: 'אפשר לצפות ולהוריד בפורטל', email: true },
  { key: 'doc_new', cat: 'org', icon: 'folder', label: 'מסמך חדש', to: 'כל העובדים', when: 'כשמעלים מסמך ומסמנים "שלח התראה"',
    vars: { מסמך: 'נוהל בטיחות', קטגוריה: 'נהלים' }, title: 'מסמך חדש: {מסמך}', body: 'נוסף לקטגוריה "{קטגוריה}"', email: true },
  { key: 'org_update', cat: 'org', icon: 'bell', label: 'עדכון ארגוני', to: 'כל העובדים', when: 'כשמפרסמים עדכון ומסמנים "שלח התראה"',
    vars: { כותרת: 'שעות פעילות בחג', תיאור: 'המשרד סגור ביום ה׳' }, title: 'עדכון: {כותרת}', body: '{תיאור}', email: true },
  { key: 'org_event', cat: 'org', icon: 'calendar', label: 'אירוע חדש', to: 'כל העובדים', when: 'כשמפרסמים אירוע ומסמנים "שלח התראה"',
    vars: { כותרת: 'ערב צוות', תאריך: '20/12/2026', תיאור: 'נפגשים ב-19:00' }, title: 'אירוע חדש: {כותרת}', body: '{תאריך}\n{תיאור}', email: true },
];

// טריגרים להתראות מותאמות — נבדקים כל בוקר (07:00)
export const RECIPIENTS = { employee: 'העובד עצמו', manager: 'המנהל הישיר', admins: 'מנהלי המערכת' };
export const TRIGGERS = [
  { key: 'no_clockout', cat: 'attendance', icon: 'clock', label: 'עובד לא החתים יציאה', info: 'משמרת פתוחה יותר מהמספר שנקבע של שעות',
    param: { label: 'שעות משמרת פתוחה', def: 12, unit: 'שעות' }, recipients: ['employee', 'manager'],
    vars: { עובד: 'יוסי לוי', כניסה: '07/12 08:00', שעות: '14' }, title: 'לא החתמת יציאה', body: '{עובד} — משמרת פתוחה מאז {כניסה} ({שעות} שעות)' },
  { key: 'week_hours', cat: 'attendance', icon: 'alert', label: 'חריגה משעות שבועיות', info: 'נבדק בכל יום ראשון על השבוע שהסתיים',
    param: { label: 'סף שעות שבועי', def: 42, unit: 'שעות' }, recipients: ['manager', 'admins'],
    vars: { עובד: 'יוסי לוי', שעות: '47.5', סף: '42' }, title: 'חריגת שעות: {עובד}', body: '{שעות} שעות בשבוע שעבר (סף {סף})' },
  { key: 'pending_requests', cat: 'attendance', icon: 'inbox', label: 'בקשות תיקון ממתינות', info: 'תזכורת יומית כשיש בקשות שלא טופלו',
    param: { label: 'ממתינות לפחות (ימים)', def: 1, unit: 'ימים' }, recipients: ['admins'],
    vars: { כמות: '3' }, title: '{כמות} בקשות תיקון שעות ממתינות', body: 'כדאי לטפל בהן לפני סגירת החודש' },
  { key: 'overdue_tasks', cat: 'tasks', icon: 'tasks', label: 'משימות באיחור — סיכום יומי', info: 'לכל אחראי שיש לו משימות שעבר מועדן',
    param: null, recipients: ['employee'],
    vars: { עובד: 'יוסי לוי', כמות: '2', משימות: 'הזמנת ציוד, תיקון מזגן' }, title: 'יש לך {כמות} משימות באיחור', body: '{משימות}' },
  { key: 'due_soon', cat: 'tasks', icon: 'calendar', label: 'תזכורת לפני תאריך יעד', info: 'למשימות פתוחות שתאריך היעד שלהן מתקרב',
    param: { label: 'ימים לפני היעד', def: 1, unit: 'ימים' }, recipients: ['employee'],
    vars: { משימה: 'הזמנת ציוד', תאריך: '09/12' }, title: 'תאריך יעד מתקרב: {משימה}', body: 'היעד: {תאריך}' },
  { key: 'monthly', cat: 'org', icon: 'calendar', label: 'תזכורת חודשית לכל העובדים', info: 'ב-1 לכל חודש — נוסח חופשי לכל העובדים (למשל: הגשת דיווחים)',
    param: null, recipients: ['employee'],
    vars: { חודש: 'דצמבר 2026' }, title: 'חודש {חודש} התחיל', body: 'נא לוודא שכל השעות של החודש הקודם מדווחות' },
];

export const byKey = (k) => BUILTIN.find((b) => b.key === k);
export const trigByKey = (k) => TRIGGERS.find((t) => t.key === k);

export function render(tpl, vars = {}) {
  return String(tpl || '').replace(/\{([^{}]+)\}/g, (_, n) => (vars[n] ?? '')).split('\n').map((l) => l.trimEnd()).filter((l) => l.trim()).join('\n');
}
