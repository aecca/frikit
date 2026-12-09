import { recordOf, textOf } from "~/lib/stored";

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

const defaultAccent = "#ea580c";

export const sampleNames = ["Diego Morales", "Diego Moraes"];

export const sampleContact = {
  company: "frikit",
  email: "hola@frikit.app",
  phone: "+51 999 000 111",
  website: "frikit.app",
  linkedin: "linkedin.com/in/tu-perfil",
  accentHex: defaultAccent,
};
const layouts: readonly SignatureInput["layout"][] = ["bar", "compact", "card"];

export function readSignature(raw: unknown): SignatureInput | null {
  const record = recordOf(raw);
  if (Object.keys(record).length === 0) return null;
  const accent = textOf(record.accentHex, 7);
  return {
    fullName: textOf(record.fullName, 200),
    role: textOf(record.role, 200),
    company: textOf(record.company, 200),
    email: textOf(record.email, 200),
    phone: textOf(record.phone, 100),
    website: textOf(record.website, 300),
    linkedin: textOf(record.linkedin, 300),
    accentHex: /^#[0-9a-f]{6}$/i.test(accent) ? accent : defaultAccent,
    layout: layouts.find((layout) => layout === record.layout) ?? "bar",
  };
}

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
  const accent = /^#[0-9a-f]{6}$/i.test(input.accentHex) ? input.accentHex : defaultAccent;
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
