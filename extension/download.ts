import type { ExtensionProblem } from "../app/lib/extension-channel";
import { openableTypes } from "../app/lib/file-kinds";
import { baseName, extensionOf } from "../app/lib/files";
import { gather } from "./port";

export type Downloaded = { file: File } | { problem: ExtensionProblem };

const listed = new Map(Object.entries(openableTypes));

const typeFor = new Map(
  Object.entries(openableTypes).flatMap(([type, extensions]) => extensions.map((extension) => [extension.slice(1), type] as const)),
);

const aliases = new Map([
  ["image/jpg", "image/jpeg"],
  ["image/x-png", "image/png"],
  ["audio/mp3", "audio/mpeg"],
  ["audio/x-wav", "audio/wav"],
  ["audio/wave", "audio/wav"],
]);

const vague = new Set(["", "application/octet-stream", "binary/octet-stream", "application/force-download", "application/x-download", "application/download"]);

const longest = 150;

export function mediaType(header: string | null) {
  const type = (header ?? "").split(";")[0].trim().toLowerCase();
  return aliases.get(type) ?? type;
}

function decoded(text: string) {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

function fromDisposition(header: string | null) {
  if (!header) return "";
  const encoded = /filename\*\s*=\s*[^']*'[^']*'([^;]+)/i.exec(header);
  if (encoded) return decoded(encoded[1].trim());
  const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(header);
  return plain ? (plain[1] ?? plain[2]).trim() : "";
}

function fromAddress(url: URL) {
  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  return decoded(url.pathname.split("/").pop() ?? "");
}

function tidy(name: string) {
  const plain = name
    .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, " ")
    .replace(/^[\s.]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= longest) return plain;
  const extension = extensionOf(plain);
  const tail = extension && extension.length < 10 ? `.${extension}` : "";
  return `${plain.slice(0, longest - tail.length)}${tail}`;
}

export function fileName(url: URL, disposition: string | null, type: string, fallback: string) {
  const given = tidy(fromDisposition(disposition) || fromAddress(url)) || fallback;
  const extensions = listed.get(type);
  const current = extensionOf(given);
  if (!extensions || extensions.includes(`.${current}`)) return given;
  return `${typeFor.has(current) ? baseName(given) : given}${extensions[0]}`;
}

export function fileType(name: string, type: string) {
  return vague.has(type) ? (typeFor.get(extensionOf(name)) ?? "") : type;
}

export async function download(url: URL, options: { limit: number; fallback: string; signal?: AbortSignal }): Promise<Downloaded> {
  try {
    const response = await fetch(url, { credentials: "include", signal: options.signal });
    const type = mediaType(response.headers.get("content-type"));
    if (!response.ok || !response.body || type === "text/html") return { problem: "download" };
    if (Number(response.headers.get("content-length")) > options.limit) {
      void response.body.cancel();
      return { problem: "tooBig" };
    }
    const reader = response.body.getReader();
    const bytes = gather();
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      bytes.add(read.value);
      if (bytes.size() > options.limit) {
        void reader.cancel();
        return { problem: "tooBig" };
      }
    }
    if (bytes.size() === 0) return { problem: "download" };
    const name = fileName(response.url ? new URL(response.url) : url, response.headers.get("content-disposition"), type, options.fallback);
    return { file: bytes.file(name, fileType(name, type)) };
  } catch {
    return { problem: "download" };
  }
}
