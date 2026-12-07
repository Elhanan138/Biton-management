import { one } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  const s = await one(`select org_name, logo_mime, logo_data, primary_h, primary_s, primary_l from settings where id = 1`);
  if (s?.logo_data) {
    return new Response(Buffer.from(s.logo_data, 'base64'), {
      headers: {
        'Content-Type': s.logo_mime,
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
        // לוגו SVG שהועלה לא יריץ סקריפטים
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      },
    });
  }
  const ch = (s?.org_name || 'פ').trim()[0].replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="hsl(${s?.primary_h ?? 150},${s?.primary_s ?? 88}%,${s?.primary_l ?? 28}%)"/><text x="32" y="43" font-family="Arial" font-size="32" fill="#fff" text-anchor="middle">${ch}</text></svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=300' } });
}
