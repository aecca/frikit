export type SignatureInput = {
  fullName: string;
  role: string;
  company: string;
  email: string;
  phone: string;
  website: string;
  linkedin: string;
  accentHex: string;
  layout: "bar" | "compact" | "card";
};

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function safeHref(raw: string, prefix = "https://"): string {
  const t = raw.trim();
  if (!t) return "";
  if (/^https?:\/\//i.test(t) || /^mailto:/i.test(t) || /^tel:/i.test(t)) return t;
  return `${prefix}${t}`;
}

export function buildSignatureHtml(input: SignatureInput): string {
  const accent = /^#[0-9a-f]{6}$/i.test(input.accentHex) ? input.accentHex : "#ea580c";
  const name = esc(input.fullName.trim() || "Tu Nombre");
  const titleLine = [input.role.trim(), input.company.trim()].filter(Boolean).map(esc).join(" · ");

  const links: string[] = [];
  if (input.email.trim()) {
    links.push(`<a href="mailto:${esc(input.email.trim())}" style="color:#3f3f46;text-decoration:none;">${esc(input.email.trim())}</a>`);
  }
  if (input.phone.trim()) {
    const tel = input.phone.replace(/[^+\d]/g, "");
    links.push(`<a href="tel:${esc(tel)}" style="color:#3f3f46;text-decoration:none;">${esc(input.phone.trim())}</a>`);
  }
  if (input.website.trim()) {
    links.push(`<a href="${esc(safeHref(input.website))}" style="color:${accent};text-decoration:none;font-weight:600;">${esc(input.website.trim().replace(/^https?:\/\//i, ""))}</a>`);
  }
  if (input.linkedin.trim()) {
    links.push(`<a href="${esc(safeHref(input.linkedin))}" style="color:#3f3f46;text-decoration:none;">LinkedIn</a>`);
  }

  const borderStyle =
    input.layout === "bar"
      ? `border-left:3px solid ${accent};padding-left:14px;`
      : input.layout === "card"
        ? `border:1px solid #e4e4e7;border-radius:10px;padding:12px 16px;background:#fafafa;`
        : `padding:4px 0;`;

  return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:1.45;color:#18181b;">
  <tr>
    <td style="${borderStyle}">
      <div style="font-size:15px;font-weight:700;color:#18181b;">${name}</div>
      ${titleLine ? `<div style="font-size:12.5px;color:#52525b;margin-top:2px;">${titleLine}</div>` : ""}
      ${links.length > 0 ? `<div style="margin-top:8px;font-size:12px;color:#52525b;">${links.join(' <span style="color:#d4d4d8;">|</span> ')}</div>` : ""}
    </td>
  </tr>
</table>`;
}

export type UtmInput = {
  baseUrl: string;
  source: string;
  medium: string;
  campaign: string;
  term?: string;
  content?: string;
};

export function buildUtmUrl(input: UtmInput): string | null {
  const raw = input.baseUrl.trim();
  if (!raw) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    const setParam = (key: string, val?: string) => {
      const clean = val?.trim();
      if (clean) url.searchParams.set(key, clean);
    };
    setParam("utm_source", input.source);
    setParam("utm_medium", input.medium);
    setParam("utm_campaign", input.campaign);
    setParam("utm_term", input.term);
    setParam("utm_content", input.content);
    return url.toString();
  } catch {
    return null;
  }
}
