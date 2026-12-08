export const SPANS = { half: 'צר', wide: 'רחב', full: 'מלא' };

// ווידג'טים של דף הפורטל (כמו "דף הבית" ב-Blossom): סדר, הצגה, רוחב ומספר פריטים — לכל משתמש
export const WIDGETS = [
  { id: 'clock', title: 'היום שלי', span: 'wide' },
  { id: 'updates', title: 'עדכונים ואירועים', span: 'half', limit: 3 },
  { id: 'my_tasks', title: 'המשימות הבאות שלי', span: 'wide', limit: 5 },
  { id: 'docs', title: 'מסמכים חדשים', span: 'half', limit: 4 },
  { id: 'onboarding', title: 'קליטה לארגון', span: 'half' },
];

export function resolveLayout(saved, isAdmin) {
  const L0 = saved || {};
  const L = L0.v === 2 ? L0 : { ...L0, order: [], span: {} };
  const avail = WIDGETS.filter((w) => !w.adminOnly || isAdmin);
  const ids = avail.map((w) => w.id);
  const order = [...(L.order || []).filter((id) => ids.includes(id)), ...ids.filter((id) => !(L.order || []).includes(id))];
  return order.map((id) => {
    const w = avail.find((x) => x.id === id);
    return { ...w, hidden: (L.hidden || []).includes(id), span: L.span?.[id] || w.span, limit: L.limit?.[id] || w.limit };
  });
}
