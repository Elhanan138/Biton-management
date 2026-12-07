import 'server-only';
import { one } from './db';
import { emailHtml } from './emailTemplate';

// שליחת מייל דרך Resend (https://resend.com). ללא RESEND_API_KEY — דילוג שקט.
export async function sendEmail({ to, subject, text, link }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return false;
  const s = await one(`select org_name, primary_h, primary_s, primary_l, (logo_data is not null) as has_logo, logo_updated_at from settings where id = 1`);
  const base = (process.env.APP_URL || '').replace(/\/$/, '');
  const color = `hsl(${s.primary_h}, ${s.primary_s}%, ${s.primary_l}%)`;
  const html = emailHtml({
    org: s.org_name, color,
    logoUrl: s.has_logo && base ? `${base}/api/theme/logo?v=${new Date(s.logo_updated_at).getTime()}` : '',
    subject, text, linkUrl: link && base ? base + link : '',
  });
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject: `${subject} · ${s.org_name}`, html, text: `${text}\n${link && base ? base + link : ''}` }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
  return true;
}
