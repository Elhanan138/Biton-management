import { redirect } from 'next/navigation';

// הועבר לדף הפורטל (ולניהול: הגדרות)
export default function Moved() { redirect('/'); }
