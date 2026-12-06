import { unzipSync, zipSync } from "fflate";
import type { CodeLanguage } from "~/lib/highlight";

export type ZipEntry = {
  id: string;
  path: string;
  data: Uint8Array;
  kind: "image" | "text" | "other";
};

export type ZipTreeFolder = {
  type: "folder";
  name: string;
  path: string;
  count: number;
  totalBytes: number;
  children: ZipTreeNode[];
};

export type ZipTreeFile = {
  type: "file";
  name: string;
  entry: ZipEntry;
};

export type ZipTreeNode = ZipTreeFolder | ZipTreeFile;

const imagePattern = /\.(?:png|jpe?g|webp|gif|svg|avif|bmp|ico)$/i;
const textPattern =
  /\.(?:txt|md|markdown|json|geojson|csv|tsv|xml|html?|xhtml|css|scss|js|mjs|cjs|ts|tsx|jsx|yml|yaml|toml|sql|log|ini|env|tex|py|go|rs|sh|srt|vtt|kml|gpx|mjml|hbs|ejs|php|rb|java|kt|swift|c|cpp|h)$/i;

// Common CP437 high-byte mappings used by legacy Windows/DOS ZIP tools for Spanish/Portuguese/Western names.
const cp437Map: Record<number, string> = {
  0x80: "Ç", 0x81: "ü", 0x82: "é", 0x83: "â", 0x84: "ä", 0x85: "à", 0x86: "å", 0x87: "ç",
  0x88: "ê", 0x89: "ë", 0x8a: "è", 0x8b: "ï", 0x8c: "î", 0x8d: "ì", 0x8e: "Ä", 0x8f: "Å",
  0x90: "É", 0x91: "æ", 0x92: "Æ", 0x93: "ô", 0x94: "ö", 0x95: "ò", 0x96: "û", 0x97: "ù",
  0x98: "ÿ", 0x99: "Ö", 0x9a: "Ü", 0x9b: "¢", 0x9c: "£", 0x9d: "¥", 0x9f: "ƒ",
  0xa0: "á", 0xa1: "í", 0xa2: "ó", 0xa3: "ú", 0xa4: "ñ", 0xa5: "Ñ", 0xa6: "ª", 0xa7: "º",
  0xa8: "¿", 0xad: "¡", 0xb5: "Á", 0xb6: "Â", 0xb7: "À", 0xc6: "ã", 0xc7: "Ã",
  0xd2: "Ê", 0xd3: "Ë", 0xd4: "È", 0xd6: "Í", 0xd7: "Î", 0xd8: "Ï", 0xe0: "Ó",
  0xe2: "Ô", 0xe3: "Ò", 0xe4: "õ", 0xe5: "Õ", 0xe9: "Ú", 0xea: "Û", 0xeb: "Ù",
};

export function decodeZipEntryName(raw: string): string {
  let hasHighByte = false;
  let allByteSized = true;
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code > 0xff) {
      allByteSized = false;
      break;
    }
    if (code >= 0x80) hasHighByte = true;
  }

  let decoded = raw;
  if (allByteSized && hasHighByte) {
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
    try {
      decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      let out = "";
      for (let i = 0; i < bytes.length; i += 1) {
        const b = bytes[i];
        out += b >= 0x80 && cp437Map[b] ? cp437Map[b] : String.fromCharCode(b);
      }
      decoded = out;
    }
  }
  return decoded.normalize("NFC");
}

export function safeEntryPath(raw: string) {
  const normalized = decodeZipEntryName(raw)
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

export function entryCodeLanguage(path: string): CodeLanguage {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "json" || ext === "geojson" || ext === "har" || ext === "webmanifest") return "json";
  if (ext === "html" || ext === "htm" || ext === "xhtml" || ext === "xml" || ext === "svg" || ext === "kml" || ext === "gpx" || ext === "mjml") {
    return "html";
  }
  if (ext === "sql") return "sql";
  if (ext === "yml" || ext === "yaml") return "yaml";
  if (ext === "toml") return "toml";
  return "plain";
}

export function looksLikeHtml(path: string, text: string): boolean {
  if (/\.(?:html?|xhtml)$/i.test(path)) return true;
  const head = text.slice(0, 600).trimStart().toLowerCase();
  return head.startsWith("<!doctype html") || head.startsWith("<html") || /<(?:table|div|body|head|style)\b/.test(head);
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
    htm: "text/html",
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

export function previewText(data: Uint8Array, limit = 120_000) {
  const slice = data.length > limit ? data.subarray(0, limit) : data;
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(slice);
  } catch {
    text = new TextDecoder("windows-1252").decode(slice);
  }
  return { text, truncated: data.length > limit };
}

export function entryFileName(path: string) {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

export function buildZipTree(entries: ZipEntry[]): ZipTreeNode[] {
  type MutableFolder = {
    name: string;
    path: string;
    folders: Map<string, MutableFolder>;
    files: ZipTreeFile[];
  };

  const root: MutableFolder = { name: "", path: "", folders: new Map(), files: [] };

  for (const entry of entries) {
    const parts = entry.path.split("/");
    let current = root;
    for (let i = 0; i < parts.length - 1; i += 1) {
      const seg = parts[i];
      let next = current.folders.get(seg);
      if (!next) {
        next = { name: seg, path: current.path ? `${current.path}/${seg}` : seg, folders: new Map(), files: [] };
        current.folders.set(seg, next);
      }
      current = next;
    }
    current.files.push({ type: "file", name: parts[parts.length - 1] || entry.path, entry });
  }

  function finalize(folder: MutableFolder): ZipTreeNode[] {
    const folderNodes: ZipTreeFolder[] = [...folder.folders.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((child) => {
        const children = finalize(child);
        const stats = children.reduce(
          (acc, node) => {
            if (node.type === "folder") {
              acc.count += node.count;
              acc.totalBytes += node.totalBytes;
            } else {
              acc.count += 1;
              acc.totalBytes += node.entry.data.length;
            }
            return acc;
          },
          { count: 0, totalBytes: 0 },
        );
        return {
          type: "folder",
          name: child.name,
          path: child.path,
          count: stats.count,
          totalBytes: stats.totalBytes,
          children,
        };
      });

    const fileNodes = [...folder.files].sort((a, b) => a.name.localeCompare(b.name));
    return [...folderNodes, ...fileNodes];
  }

  return finalize(root);
}
