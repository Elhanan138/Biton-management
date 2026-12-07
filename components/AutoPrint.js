'use client';
import { useEffect } from 'react';
export default function AutoPrint() {
  useEffect(() => { const t = setTimeout(() => window.print(), 400); return () => clearTimeout(t); }, []);
  return <button className="btn btn-primary no-print" onClick={() => window.print()}>הדפסה / שמירה כ-PDF</button>;
}
