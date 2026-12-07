import Link from 'next/link';

export default function NotFound() {
  return (
    <div style={{ minHeight: '60vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div className="card" style={{ textAlign: 'center', maxWidth: 360 }}>
        <h1>העמוד לא נמצא</h1>
        <p className="sub">ייתכן שאין לך הרשאה או שהפריט נמחק.</p>
        <Link href="/" className="btn btn-primary">חזרה לבית</Link>
      </div>
    </div>
  );
}
