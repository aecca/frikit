import { strFromU8, unzipSync, zipSync } from "fflate";

export type ZipEntry = {
  id: string;
  path: string;
  data: Uint8Array;
  kind: "image" | "text" | "other";
};

const imagePattern = /\.(?:png|jpe?g|webp|gif|svg|avif|bmp|ico)$/i;
const textPattern = /\.(?:txt|md|markdown|json|csv|tsv|xml|html?|css|js|ts|tsx|jsx|yml|yaml|sql|log|ini|env|tex|py|go|rs|sh)$/i;

export function safeEntryPath(raw: string) {
  const normalized = raw
    .replace(/\\/g, "/")
    .split("/")
    .filter((segment) => segment !== "" && segment !== "." && segment !== "..")
    .join("/");
  return normalized || "file";
}

export function entryKind(path: string): ZipEntry["kind"] {
  if (imagePattern.test(path)) return "image";
  if (textPattern.test(path)) return "text";
  return "other";
}

export function entryMime(path: string) {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
    svg: "image/svg+xml",
    pdf: "application/pdf",
    json: "application/json",
    csv: "text/csv",
    xml: "application/xml",
    txt: "text/plain",
    md: "text/markdown",
    html: "text/html",
  };
  return map[ext] ?? "application/octet-stream";
}

export function readZipArchive(bytes: Uint8Array): ZipEntry[] {
  const files = unzipSync(bytes);
  const entries: ZipEntry[] = [];
  for (const [rawPath, data] of Object.entries(files)) {
    if (rawPath.endsWith("/") && data.length === 0) continue;
    if (rawPath.startsWith("__MACOSX/") || rawPath.endsWith("/.DS_Store") || rawPath === ".DS_Store") continue;
    const path = safeEntryPath(rawPath);
    entries.push({ id: `${path}:${entries.length}`, path, data, kind: entryKind(path) });
  }
  entries.sort((a, b) => a.path.localeCompare(b.path));
  return entries;
}

export function buildZipArchive(entries: Pick<ZipEntry, "path" | "data">[]) {
  const map: Record<string, Uint8Array> = {};
  const taken = new Set<string>();
  for (const entry of entries) {
    let path = safeEntryPath(entry.path);
    if (taken.has(path.toLowerCase())) {
      const dot = path.lastIndexOf(".");
      const stem = dot > 0 ? path.slice(0, dot) : path;
      const ext = dot > 0 ? path.slice(dot) : "";
      let copy = 2;
      while (taken.has(`${stem} (${copy})${ext}`.toLowerCase())) copy += 1;
      path = `${stem} (${copy})${ext}`;
    }
    taken.add(path.toLowerCase());
    map[path] = entry.data;
  }
  return zipSync(map, { level: 6 });
}

export function previewText(data: Uint8Array, limit = 60_000) {
  const slice = data.length > limit ? data.subarray(0, limit) : data;
  return { text: strFromU8(slice, true), truncated: data.length > limit };
}

export function entryFileName(path: string) {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}
