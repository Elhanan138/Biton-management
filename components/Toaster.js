'use client';
import { useEffect, useState } from 'react';
import { useSearchParams, usePathname, useRouter } from 'next/navigation';

// טוסטים בסגנון sonner (כמו ב-Blossom): קוראים ?msg / ?err מהפעולה, מציגים ומנקים את ה-URL
export default function Toaster() {
  const sp = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const [items, setItems] = useState([]);
  useEffect(() => {
    const msg = sp.get('msg'), err = sp.get('err');
    if (!msg && !err) return;
    const id = Date.now() + Math.random();
    setItems((x) => [...x.slice(-3), { id, text: err || msg, type: err ? 'err' : 'ok' }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4000);
    const n = new URLSearchParams(sp); n.delete('msg'); n.delete('err');
    router.replace(path + (n.size ? `?${n}` : ''), { scroll: false });
  }, [sp, path, router]);
  return (
    <div className="toaster" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast toast-${t.type}`} role={t.type === 'err' ? 'alert' : 'status'}>
          <span className="toast-ic">{t.type === 'err' ? '!' : '✓'}</span>
          <span style={{ flex: 1 }}>{t.text}</span>
          <button className="toast-x" aria-label="סגירה" onClick={() => setItems((x) => x.filter((i) => i.id !== t.id))}>×</button>
        </div>
      ))}
    </div>
  );
}
