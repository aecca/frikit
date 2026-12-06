import type { ImageFormat } from "~/lib/image";

export type SvgDimensions = { width: number; height: number };
export type SvgRasterFormat = Extract<ImageFormat, "png" | "jpeg" | "webp">;

export const sampleSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 160" width="240" height="160">
  <!-- Ejemplo SVG -->
  <rect x="12" y="12" width="216" height="136" rx="24" fill="#18181b" />
  <circle cx="84" cy="80" r="36" fill="#f97316" />
  <rect x="132" y="48" width="64" height="64" rx="14" fill="#38bdf8" />
</svg>`;

function parseNumberAttr(svgTag: string, name: string): number | null {
  const match = svgTag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  if (!match) return null;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function parseSvgDimensions(markup: string): SvgDimensions {
  const tag = markup.match(/<svg\b[^>]*>/i)?.[0] ?? "";
  const width = parseNumberAttr(tag, "width");
  const height = parseNumberAttr(tag, "height");
  if (width && height) return { width: Math.round(width), height: Math.round(height) };

  const viewBox = tag.match(/\bviewBox\s*=\s*["']([^"']+)["']/i)?.[1];
  if (viewBox) {
    const parts = viewBox
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
      if (width) return { width: Math.round(width), height: Math.max(1, Math.round((width * parts[3]) / parts[2])) };
      if (height) return { width: Math.max(1, Math.round((height * parts[2]) / parts[3])), height: Math.round(height) };
      return { width: Math.round(parts[2]), height: Math.round(parts[3]) };
    }
  }
  return { width: 512, height: 512 };
}

export function isValidSvg(markup: string) {
  return /<svg\b[^>]*>/i.test(markup) && /<\/svg>/i.test(markup);
}

export function sanitizeSvg(markup: string) {
  return markup
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, "");
}

export function optimizeSvg(markup: string, precision = 2) {
  const clean = sanitizeSvg(markup)
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<metadata\b[\s\S]*?<\/metadata>/gi, "")
    .replace(/\s+(?:xmlns:)?(?:inkscape|sodipodi|sketch|figma):[a-z0-9_-]+\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/\s+data-name\s*=\s*("[^"]*"|'[^']*')/gi, "")
    .replace(/\r?\n|\t/g, " ")
    .replace(/>\s+</g, "><")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (precision < 0) return clean;
  const factor = 10 ** precision;
  return clean.replace(/\d+\.\d{3,}/g, (token) => {
    const rounded = Math.round(Number(token) * factor) / factor;
    return String(rounded);
  });
}

export function ensureSvgSize(markup: string, width: number, height: number) {
  const safe = sanitizeSvg(markup).trim();
  const hasXmlns = /\bxmlns=/.test(safe);
  return safe.replace(/<svg\b([^>]*)>/i, (_, attrs: string) => {
    const stripped = attrs.replace(/\s+(?:width|height)\s*=\s*("[^"]*"|'[^']*')/gi, "");
    const ns = hasXmlns ? "" : ' xmlns="http://www.w3.org/2000/svg"';
    return `<svg${ns}${stripped} width="${width}" height="${height}">`;
  });
}

export async function renderSvgToRaster(
  markup: string,
  width: number,
  height: number,
  format: SvgRasterFormat,
  background: string | null,
): Promise<Blob> {
  const sized = ensureSvgSize(markup, width, height);
  const svgBlob = new Blob([sized], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);
  let blob: Blob | null;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Invalid SVG"));
      el.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    if (background || format === "jpeg") {
      ctx.fillStyle = background || "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.drawImage(img, 0, 0, width, height);
    const mime = format === "jpeg" ? "image/jpeg" : format === "webp" ? "image/webp" : "image/png";
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, format === "png" ? undefined : 0.92));
    canvas.width = 0;
    canvas.height = 0;
  } finally {
    URL.revokeObjectURL(url);
  }
  if (!blob) throw new Error("Encode failed");
  return blob;
}
