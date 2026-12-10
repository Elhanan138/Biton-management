import './globals.css';
import { Suspense } from 'react';
import { getSettings } from '@/lib/server';
import Toaster from '@/components/Toaster';
import ConfirmHost from '@/components/Confirm';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const s = await getSettings();
  const v = s?.logo_updated_at ? new Date(s.logo_updated_at).getTime() : 0;
  return {
    title: s?.org_name || 'הפורטל הארגוני',
    icons: {
      icon: [32, 192].map((n) => ({ url: `/api/theme/icon?s=${n}&v=${v}`, sizes: `${n}x${n}`, type: 'image/png' })),
      apple: { url: `/api/theme/icon?s=180&v=${v}`, sizes: '180x180' },
    },
    appleWebApp: { capable: true, title: s?.org_name || 'הפורטל', statusBarStyle: 'default' },
  };
}

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#ffffff' };

export default async function RootLayout({ children }) {
  const s = await getSettings();
  const vars = s ? `:root{--p-h:${s.primary_h};--p-s:${s.primary_s}%;--p-l:${s.primary_l}%}` : '';
  return (
    <html lang="he" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Assistant:wght@400;500;600&family=Heebo:wght@500;600&display=swap" rel="stylesheet" />
        <style dangerouslySetInnerHTML={{ __html: vars }} />
      </head>
      <body>{children}<Suspense fallback={null}><Toaster /></Suspense><ConfirmHost /></body>
    </html>
  );
}
