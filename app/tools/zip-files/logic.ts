import type { CodeLanguage } from "~/lib/highlight";
import { readableProblem, type ArchiveRecord, type EntryProblem } from "./archive";

export type ZipSource = { type: "file"; data: Uint8Array<ArrayBuffer> } | { type: "archive"; blob: Blob; record: ArchiveRecord };

export type ZipEntry = {
  id: string;
  path: string;
  size: number;
  modified: number | null;
  kind: "image" | "text" | "other";
  source: ZipSource;
};

export type ZipFolder = { path: string; modified: number | null };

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

type Writable = {
  write(data: Uint8Array<ArrayBuffer>): Promise<void>;
  close(): Promise<void>;
  abort(reason?: unknown): Promise<void>;
};

export type DirectoryLike = {
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirectoryLike>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<{ createWritable(): Promise<Writable> }>;
};

const imagePattern = /\.(?:png|jpe?g|webp|gif|svg|avif|bmp|ico)$/i;
const textPattern =
  /\.(?:txt|md|markdown|json|geojson|csv|tsv|xml|html?|xhtml|css|scss|js|mjs|cjs|ts|tsx|jsx|yml|yaml|toml|sql|log|ini|env|tex|py|go|rs|sh|srt|vtt|kml|gpx|mjml|hbs|ejs|php|rb|java|kt|swift|c|cpp|h)$/i;
const packedPattern =
  /\.(?:jpe?g|png|gif|webp|avif|heic|heif|mp3|m4a|aac|ogg|opus|flac|mp4|m4v|mov|webm|mkv|avi|zip|7z|rar|gz|tgz|bz2|xz|zst|docx|xlsx|pptx|odt|ods|odp|epub|jar|apk|woff2?)$/i;
const methodNames: Record<number, string> = {
  1: "Shrink",
  6: "Implode",
  9: "Deflate64",
  12: "BZip2",
  14: "LZMA",
  93: "Zstandard",
  95: "XZ",
  96: "JPEG",
  97: "WavPack",
  98: "PPMd",
};

function cleanPath(raw: string) {
  const segments = raw
    .normalize("NFC")
    .replace(/\\/g, "/")
    .split("/")
    .filter((segment) => segment !== "" && segment !== "." && segment !== "..");
  if (/^[a-z]:$/i.test(segments[0] ?? "")) segments.shift();
  return segments.join("/");
}

export function safeEntryPath(raw: string) {
  return cleanPath(raw) || "file";
}

export function insideFolder(path: string, folder: string) {
  return path === folder || path.startsWith(`${folder}/`);
}

function isJunk(path: string) {
  return insideFolder(path, "__MACOSX") || path === ".DS_Store" || path.endsWith("/.DS_Store");
}

export function entryKind(path: string): ZipEntry["kind"] {
  if (imagePattern.test(path)) return "image";
  if (textPattern.test(path)) return "text";
  return "other";
}

export function archiveContents(blob: Blob, records: ArchiveRecord[], prefix: string) {
  const entries: ZipEntry[] = [];
  const folders: ZipFolder[] = [];
  records.forEach((record, index) => {
    const path = cleanPath(record.name);
    if (!path || isJunk(path)) return;
    if (record.directory) {
      folders.push({ path, modified: record.modified });
      return;
    }
    entries.push({
      id: `${prefix}:${index}`,
      path,
      size: record.size,
      modified: record.modified,
      kind: entryKind(path),
      source: { type: "archive", blob, record },
    });
  });
  entries.sort((a, b) => a.path.localeCompare(b.path));
  return { entries, folders };
}

export function isEncrypted(entry: ZipEntry) {
  return entry.source.type === "archive" && (entry.source.record.encryption === "zipcrypto" || entry.source.record.encryption === "aes");
}

export function knownProblem(entry: ZipEntry): EntryProblem | null {
  return entry.source.type === "archive" ? readableProblem(entry.source.record) : null;
}

export function methodName(method: number) {
  return methodNames[method] ?? `#${method}`;
}

export function shouldStore(entry: ZipEntry) {
  return entry.source.type === "archive" ? entry.source.record.method === 0 : packedPattern.test(entry.path);
}

export function uniquePaths(paths: string[]) {
  const taken = new Set<string>();
  return paths.map((path) => {
    const slash = path.lastIndexOf("/");
    const dot = path.lastIndexOf(".");
    const cut = dot > slash + 1 ? dot : path.length;
    let candidate = path;
    for (let copy = 2; taken.has(candidate.toLowerCase()); copy += 1) {
      candidate = `${path.slice(0, cut)} (${copy})${path.slice(cut)}`;
    }
    taken.add(candidate.toLowerCase());
    return candidate;
  });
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

export function countLines(data: Uint8Array) {
  if (data.length === 0) return 0;
  let lines = 0;
  for (let i = 0; i < data.length; i += 1) if (data[i] === 10) lines += 1;
  return data[data.length - 1] === 10 ? lines : lines + 1;
}

export function entryFileName(path: string) {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

export function buildZipTree(entries: ZipEntry[], folders: ZipFolder[] = []): ZipTreeNode[] {
  type MutableFolder = {
    name: string;
    path: string;
    folders: Map<string, MutableFolder>;
    files: ZipTreeFile[];
  };

  const root: MutableFolder = { name: "", path: "", folders: new Map(), files: [] };

  function folderAt(segments: string[]) {
    let current = root;
    for (const segment of segments) {
      let next = current.folders.get(segment);
      if (!next) {
        next = { name: segment, path: current.path ? `${current.path}/${segment}` : segment, folders: new Map(), files: [] };
        current.folders.set(segment, next);
      }
      current = next;
    }
    return current;
  }

  for (const folder of folders) folderAt(folder.path.split("/"));
  for (const entry of entries) {
    const parts = entry.path.split("/");
    folderAt(parts.slice(0, -1)).files.push({ type: "file", name: parts[parts.length - 1] || entry.path, entry });
  }

  function finalize(folder: MutableFolder): ZipTreeNode[] {
    const folderNodes: ZipTreeFolder[] = [...folder.folders.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((child) => {
        const children = finalize(child);
        let count = 0;
        let totalBytes = 0;
        for (const node of children) {
          count += node.type === "folder" ? node.count : 1;
          totalBytes += node.type === "folder" ? node.totalBytes : node.entry.size;
        }
        return { type: "folder", name: child.name, path: child.path, count, totalBytes, children };
      });
    const fileNodes = [...folder.files].sort((a, b) => a.name.localeCompare(b.name));
    return [...folderNodes, ...fileNodes];
  }

  return finalize(root);
}

export function folderName(name: string, fallback: string) {
  const clean = Array.from(name, (char) => (char.charCodeAt(0) < 32 || '\\/:*?"<>|'.includes(char) ? "-" : char))
    .join("")
    .replace(/[\s.]+$/, "")
    .trim();
  return clean || fallback;
}

export function extractionPlan(name: string, paths: string[]) {
  const top = paths[0]?.split("/")[0] ?? "";
  const nested = top !== "" && paths.every((path) => insideFolder(path, top)) && paths.some((path) => path !== top);
  return nested ? { folder: folderName(top, name), strip: `${top}/` } : { folder: name, strip: "" };
}

export async function freeFolderName(root: DirectoryLike, base: string) {
  for (let copy = 1; copy < 1000; copy += 1) {
    const name = copy === 1 ? base : `${base} (${copy})`;
    try {
      await root.getDirectoryHandle(name);
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotFoundError") return name;
      if (!(error instanceof DOMException && error.name === "TypeMismatchError")) throw error;
    }
  }
  throw new Error("No free folder name");
}

export function folderWriter(root: DirectoryLike) {
  const made = new Map<string, Promise<DirectoryLike>>();

  function folder(path: string): Promise<DirectoryLike> {
    if (!path) return Promise.resolve(root);
    let found = made.get(path);
    if (!found) {
      const cut = path.lastIndexOf("/");
      found = folder(path.slice(0, Math.max(0, cut))).then((parent) => parent.getDirectoryHandle(path.slice(cut + 1), { create: true }));
      made.set(path, found);
    }
    return found;
  }

  async function file(path: string, data: Uint8Array<ArrayBuffer>) {
    const cut = path.lastIndexOf("/");
    const parent = await folder(path.slice(0, Math.max(0, cut)));
    const handle = await parent.getFileHandle(path.slice(cut + 1), { create: true });
    const stream = await handle.createWritable();
    try {
      await stream.write(data);
      await stream.close();
    } catch (error) {
      await stream.abort().catch(() => undefined);
      throw error;
    }
  }

  return { folder, file };
}
