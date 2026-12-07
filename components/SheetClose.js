'use client';
// כפתור סגירה לחלונית שנפתחת מלמטה (details)
export default function SheetClose({ label = 'סיום', className = 'btn btn-primary' }) {
  return <button type="button" className={className} onClick={(e) => { const d = e.currentTarget.closest('details'); if (d) d.open = false; }}>{label}</button>;
}
