import { readableHost, readableText, readableUrl, webAddress } from "~/lib/web-url";

export type Robots = "index, follow" | "noindex, follow" | "index, nofollow" | "noindex, nofollow";

export const robotsOptions: Robots[] = ["index, follow", "noindex, follow", "index, nofollow", "noindex, nofollow"];

export type TwitterCard = "summary_large_image" | "summary";

export type SeoInput = {
  title: string;
  description: string;
  url: string;
  siteName: string;
  imageUrl: string;
  twitterCard: TwitterCard;
  robots: Robots;
};

export const emptyInput: SeoInput = {
  title: "",
  description: "",
  url: "",
  siteName: "",
  imageUrl: "",
  twitterCard: "summary_large_image",
  robots: "index, follow",
};

export type ImportProblem = "invalid" | "tooLong" | "private" | "unreachable" | "redirects" | "notFound" | "refused" | "empty" | "offline" | "unavailable";

export type Imported = { input: SeoInput } | { problem: ImportProblem; status?: number };

const maxImportLength = 500;

function clean(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

export function absoluteUrl(text: string) {
  const url = webAddress(text);
  return url ? readableUrl(url.href) : null;
}

export function breadcrumbOf(text: string) {
  const url = webAddress(text);
  if (!url) return null;
  const host = readableHost(url.hostname);
  const origin = `${url.protocol}//${host}${url.port ? `:${url.port}` : ""}`;
  const segments = url.pathname.split("/").filter(Boolean).map(readableText);
  return { host: host.replace(/^www\./, ""), trail: [origin, ...segments].join(" › ") };
}

export function robotsOf(content: string): Robots {
  const directives = content.toLowerCase().split(/[\s,]+/);
  const none = directives.includes("none");
  const index = none || directives.includes("noindex") ? "noindex" : "index";
  const follow = none || directives.includes("nofollow") ? "nofollow" : "follow";
  return `${index}, ${follow}`;
}

export function importTarget(text: string): { href: string } | { problem: ImportProblem } {
  const url = webAddress(text);
  if (!url) return { problem: "invalid" };
  if (url.href.length > maxImportLength) return { problem: "tooLong" };
  return { href: url.href };
}

function textOf(record: Record<string, unknown>, key: string) {
  const value = record[key];
  return typeof value === "string" ? clean(value) : "";
}

function resolved(href: string, base: string) {
  if (!href) return "";
  try {
    const url = new URL(href, base || undefined);
    return url.protocol === "https:" || url.protocol === "http:" ? readableUrl(url.href) : "";
  } catch {
    return "";
  }
}

export function readImport(status: number, body: unknown): Imported {
  if (status === 400) return { problem: "private" };
  if (status === 502 || status === 504) return { problem: "unreachable" };
  const data = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  const seo = data && typeof data.seo === "object" && data.seo !== null ? (data.seo as Record<string, unknown>) : null;
  if (status !== 200 || !data || !seo) return { problem: "unavailable" };
  const page = typeof data.status === "number" ? data.status : 0;
  if (page === 0) return { problem: "redirects" };
  if (page === 404 || page === 410) return { problem: "notFound" };
  if (page >= 400) return { problem: "refused", status: page };
  const base = typeof data.finalUrl === "string" ? data.finalUrl : "";
  const input: SeoInput = {
    title: textOf(seo, "title") || textOf(seo, "ogTitle"),
    description: textOf(seo, "description") || textOf(seo, "ogDescription"),
    url: resolved(textOf(seo, "canonical"), base) || resolved(base, ""),
    siteName: textOf(seo, "ogSiteName"),
    imageUrl: resolved(textOf(seo, "ogImage"), base),
    twitterCard: textOf(seo, "twitterCard") === "summary" ? "summary" : "summary_large_image",
    robots: robotsOf(textOf(seo, "robots")),
  };
  if (!input.title && !input.description && !input.imageUrl) return { problem: "empty" };
  return { input };
}

function escapeAttr(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeText(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function buildSeoHeadHtml(input: SeoInput): string {
  const lines: string[] = [];
  const title = clean(input.title);
  const desc = clean(input.description);
  const url = absoluteUrl(input.url);
  const site = clean(input.siteName);
  const img = absoluteUrl(input.imageUrl);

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
  lines.push("<!-- X (Twitter) -->");
  lines.push(`<meta name="twitter:card" content="${input.twitterCard}" />`);
  if (title) lines.push(`<meta name="twitter:title" content="${escapeAttr(title)}" />`);
  if (desc) lines.push(`<meta name="twitter:description" content="${escapeAttr(desc)}" />`);
  if (img) lines.push(`<meta name="twitter:image" content="${escapeAttr(img)}" />`);

  return lines.join("\n").trim();
}
