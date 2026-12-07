// תבנית המייל — משותפת לשליחה בשרת ולתצוגה המקדימה בדפדפן
const esc = (x) => String(x || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function emailHtml({ org, color, logoUrl, subject, text, linkUrl }) {
  const logo = logoUrl ? `<img src="${logoUrl}" alt="" height="36" style="display:block;margin-bottom:12px" onerror="this.remove()">` : '';
  const btn = linkUrl ? `<p><a href="${linkUrl}" style="background:${color};color:#fff;padding:10px 20px;border-radius:999px;text-decoration:none;display:inline-block">פתיחה בפורטל</a></p>` : '';
  return `<div dir="rtl" style="font-family:Assistant,Arial,sans-serif;max-width:520px;margin:auto;padding:24px;border-top:4px solid ${color}">
    ${logo}<div style="color:#666;font-size:13px">${esc(org)}</div>
    <h2 style="margin:6px 0 12px;font-size:18px">${esc(subject)}</h2>
    <p style="font-size:15px;line-height:1.6;white-space:pre-line">${esc(text)}</p>${btn}</div>`;
}
