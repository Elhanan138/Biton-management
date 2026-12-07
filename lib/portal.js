// ווידג'טים של דף הפורטל (כמו "דף הבית" ב-Blossom): סדר, הצגה, רוחב ומספר פריטים — לכל משתמש
export const WIDGETS = [
  { id: 'stats', title: 'כרטיסי נתונים', span: 'full' },
  { id: 'updates', title: 'עדכונים מהארגון', span: 'full', limit: 3 },
  { id: 'my_tasks', title: 'המשימות שלי', span: 'half', limit: 7 },
  { id: 'clock', title: 'שעון נוכחות', span: 'half' },
  { id: 'onboarding', title: 'קליטה לארגון', span: 'half' },
  { id: 'docs', title: 'מסמכים אחרונים', span: 'half', limit: 5 },
];

export function resolveLayout(saved, isAdmin) {
  const L = saved || {};
  const avail = WIDGETS.filter((w) => !w.adminOnly || isAdmin);
  const ids = avail.map((w) => w.id);
  const order = [...(L.order || []).filter((id) => ids.includes(id)), ...ids.filter((id) => !(L.order || []).includes(id))];
  return order.map((id) => {
    const w = avail.find((x) => x.id === id);
    return { ...w, hidden: (L.hidden || []).includes(id), span: L.span?.[id] || w.span, limit: L.limit?.[id] || w.limit };
  });
}
