import { redirect } from 'next/navigation';

// קישורים ישנים/התראות → המשימה נפתחת בחלון בתוך רשימת המשימות
export default async function TaskRedirect({ params }) {
  const { id } = await params;
  redirect(`/tasks?task=${Number(id) || ''}`);
}
