import 'server-only';
import { one } from './db';

// שליחת מייל דרך Resend (https://resend.com). ללא RESEND_API_KEY — דילוג שקט.
export async function sendEmail({ to, subject, text, link }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return false;
  const s = await one(`select org_name, primary_h, primary_s, primary_l, (logo_data is not null) as has_logo, logo_updated_at from settings where id = 1`);
  const base = (process.env.APP_URL || '').replace(/\/$/, '');
  const color = `hsl(${s.primary_h}, ${s.primary_s}%, ${s.primary_l}%)`;
  const esc = (x) => String(x || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const logo = s.has_logo && base ? `<img src="${base}/api/theme/logo?v=${new Date(s.logo_updated_at).getTime()}" alt="" height="36" style="display:block;margin-bottom:12px">` : '';
  const btn = link && base ? `<p><a href="${base}${link}" style="background:${color};color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;display:inline-block">פתיחה בפורטל</a></p>` : '';
  const html = `<div dir="rtl" style="font-family:Assistant,Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border-top:4px solid ${color}">
    ${logo}<div style="color:#666;font-size:13px">${esc(s.org_name)}</div>
    <h2 style="margin:6px 0 12px;font-size:18px">${esc(subject)}</h2>
    <p style="font-size:15px;line-height:1.6;white-space:pre-line">${esc(text)}</p>${btn}</div>`;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject: `${subject} · ${s.org_name}`, html, text: `${text}\n${link && base ? base + link : ''}` }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}`);
  return true;
}
