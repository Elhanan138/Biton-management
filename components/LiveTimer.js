'use client';
import { useEffect, useState } from 'react';

export default function LiveTimer({ since, baseHours = 0, className, seconds = true }) {
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const extra = since && now ? Math.max(0, now - new Date(since).getTime()) : 0;
  const total = Math.floor(baseHours * 3600 + extra / 1000);
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return <span className={className} suppressHydrationWarning>{pad(h)}:{pad(m)}{seconds ? ':' + pad(s) : ''}</span>;
}
