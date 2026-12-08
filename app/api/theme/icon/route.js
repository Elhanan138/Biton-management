import sharp from 'sharp';
import { one } from '@/lib/db';

export const dynamic = 'force-dynamic';

// favicon / אייקון אפליקציה מהלוגו של הארגון: PNG ריבועי בגדלים שונים
export async function GET(req) {
  const size = Math.min(512, Math.max(16, Number(new URL(req.url).searchParams.get('s')) || 32));
  const s = await one(`select org_name, logo_mime, logo_data, primary_h, primary_s, primary_l from settings where id = 1`);
  let src;
  if (s?.logo_data) src = Buffer.from(s.logo_data, 'base64');
  else {
    const ch = (s?.org_name || 'פ').trim()[0].replace(/[<>&"]/g, '');
    src = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="hsl(${s?.primary_h ?? 150},${s?.primary_s ?? 88}%,${s?.primary_l ?? 28}%)"/><text x="32" y="43" font-family="Arial" font-size="32" fill="#fff" text-anchor="middle">${ch}</text></svg>`);
  }
  try {
    const pad = s?.logo_data && size >= 64 ? Math.round(size * 0.1) : 0;
    const inner = size - pad * 2;
    const img = await sharp(src, { density: 300 }).resize(inner, inner, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: s?.logo_data && size >= 64 ? 1 : 0 } })
      .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 255, g: 255, b: 255, alpha: 1 } })
      .png().toBuffer();
    return new Response(img, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' } });
  } catch {
    return Response.redirect(new URL('/api/theme/logo', req.url), 302);
  }
}
