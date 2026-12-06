export type SeoInput = {
  title: string;
  description: string;
  url: string;
  siteName: string;
  imageUrl: string;
  twitterCard: "summary_large_image" | "summary";
  robots: "index, follow" | "noindex, follow" | "noindex, nofollow";
};

export type MetricStatus = "empty" | "short" | "good" | "long";

// Approximate Google SERP Arial pixel width (20px title, 14px description)
const narrowChars = new Set("ilI1|!.,;:'`[]()fjt ");
const wideChars = new Set("MW@#%&QGDO0mw");

export function estimatePixelWidth(text: string, fontSizePx: number): number {
  let units = 0;
  for (const ch of text) {
    if (narrowChars.has(ch)) units += 0.32;
    else if (wideChars.has(ch)) units += 0.82;
    else if (ch >= "A" && ch <= "Z") units += 0.67;
    else units += 0.54;
  }
  return Math.round(units * fontSizePx);
}

export function titleStatus(title: string): { chars: number; px: number; status: MetricStatus } {
  const clean = title.trim();
  const chars = clean.length;
  const px = estimatePixelWidth(clean, 20);
  if (chars === 0) return { chars, px, status: "empty" };
  if (chars < 25) return { chars, px, status: "short" };
  if (px > 600 || chars > 62) return { chars, px, status: "long" };
  return { chars, px, status: "good" };
}

export function descriptionStatus(description: string): { chars: number; px: number; status: MetricStatus } {
  const clean = description.trim();
  const chars = clean.length;
  const px = estimatePixelWidth(clean, 14);
  if (chars === 0) return { chars, px, status: "empty" };
  if (chars < 70) return { chars, px, status: "short" };
  if (px > 920 || chars > 160) return { chars, px, status: "long" };
  return { chars, px, status: "good" };
}

export function parseBreadcrumb(rawUrl: string): { host: string; trail: string } {
  try {
    const parsed = new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`);
    const segments = parsed.pathname.split("/").filter(Boolean);
    return {
      host: parsed.hostname.replace(/^www\./, ""),
      trail: segments.length > 0 ? `${parsed.origin} › ${segments.join(" › ")}` : parsed.origin,
    };
  } catch {
    return { host: "ejemplo.com", trail: "https://ejemplo.com" };
  }
}

function escapeAttr(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeText(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function buildSeoHeadHtml(input: SeoInput): string {
  const lines: string[] = [];
  const title = input.title.trim();
  const desc = input.description.trim();
  const url = input.url.trim();
  const site = input.siteName.trim();
  const img = input.imageUrl.trim();

  if (title) lines.push(`<title>${escapeText(title)}</title>`);
  if (desc) lines.push(`<meta name="description" content="${escapeAttr(desc)}" />`);
  if (url) lines.push(`<link rel="canonical" href="${escapeAttr(url)}" />`);
  if (input.robots !== "index, follow") lines.push(`<meta name="robots" content="${input.robots}" />`);

  lines.push("");
  lines.push("<!-- Open Graph (WhatsApp, Facebook, LinkedIn) -->");
  lines.push(`<meta property="og:type" content="website" />`);
  if (site) lines.push(`<meta property="og:site_name" content="${escapeAttr(site)}" />`);
  if (title) lines.push(`<meta property="og:title" content="${escapeAttr(title)}" />`);
  if (desc) lines.push(`<meta property="og:description" content="${escapeAttr(desc)}" />`);
  if (url) lines.push(`<meta property="og:url" content="${escapeAttr(url)}" />`);
  if (img) lines.push(`<meta property="og:image" content="${escapeAttr(img)}" />`);

  lines.push("");
  lines.push("<!-- Twitter / X -->");
  lines.push(`<meta name="twitter:card" content="${input.twitterCard}" />`);
  if (title) lines.push(`<meta name="twitter:title" content="${escapeAttr(title)}" />`);
  if (desc) lines.push(`<meta name="twitter:description" content="${escapeAttr(desc)}" />`);
  if (img) lines.push(`<meta name="twitter:image" content="${escapeAttr(img)}" />`);

  return lines.join("\n").trim();
}
