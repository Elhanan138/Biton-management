import { getSettings } from '@/lib/server';

export default async function manifest() {
  const s = await getSettings();
  const v = s?.logo_updated_at ? new Date(s.logo_updated_at).getTime() : 0;
  const name = s?.org_name || 'הפורטל הארגוני';
  return {
    name, short_name: name.slice(0, 20), start_url: '/', display: 'standalone', dir: 'rtl', lang: 'he',
    background_color: '#ffffff', theme_color: `hsl(${s?.primary_h ?? 150} ${s?.primary_s ?? 88}% ${s?.primary_l ?? 28}%)`,
    icons: [192, 512].map((n) => ({ src: `/api/theme/icon?s=${n}&v=${v}`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' })),
  };
}
