// פריטי פיתוח — קונפיגורציה משותפת
export const DEV_KIND = { bug: 'באג / תקלה', improvement: 'הצעה לשיפור', feature: 'פיצ׳ר חדש', other: 'אחר' };
export const DEV_KIND_COLOR = { bug: 'var(--destructive)', improvement: 'hsl(200 70% 50%)', feature: 'var(--primary)', other: 'hsl(260 50% 60%)' };
export const DEV_KIND_ICON = { bug: 'alert', improvement: 'edit', feature: 'plus', other: 'more' };
export const DEV_STEPS = [['new', 'התקבלה'], ['review', 'בבדיקה'], ['in_progress', 'בטיפול'], ['done', 'בוצעה']];
export const DEV_STATUS = { ...Object.fromEntries(DEV_STEPS), frozen: 'הוקפאה' };
export const DEV_STATUS_CHIP = { new: 'chip-info', review: 'chip-warning', in_progress: 'chip-primary', done: 'chip-success', frozen: '' };
export const DEV_PRIORITY = { low: 'נמוכה', medium: 'בינונית', high: 'גבוהה', blocker: 'גבוהה-חוסם' };
export const DEV_PRIORITY_CHIP = { low: '', medium: '', high: 'chip-warning', blocker: 'chip-danger' };
