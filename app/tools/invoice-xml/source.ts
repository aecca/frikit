import { unzipSync } from "fflate";

export type SourceProblem = "brokenZip" | "emptyZip" | "tooBig" | "pdf" | "page" | "empty";

export type Source = { name: string; container?: string } & ({ text: string } | { problem: SourceProblem });

export const maxXmlBytes = 20 * 1024 * 1024;

const utf8 = new TextDecoder("utf-8", { fatal: true });
const windows1252 = new TextDecoder("windows-1252");

export function isZip(bytes: Uint8Array) {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 3 && bytes[3] === 4) || (bytes[2] === 5 && bytes[3] === 6))
  );
}

function strictUtf8(bytes: Uint8Array) {
  try {
    return utf8.decode(bytes);
  } catch {
    return undefined;
  }
}

function hasHighBytes(bytes: Uint8Array) {
  for (const byte of bytes) if (byte > 0x7f) return true;
  return false;
}

export function declaredEncoding(bytes: Uint8Array) {
  const head = windows1252.decode(bytes.subarray(0, 300));
  const declaration = /^<\?xml\s[^>]*?\?>/.exec(head);
  return declaration ? /\sencoding\s*=\s*["']([A-Za-z][A-Za-z0-9._-]*)["']/.exec(declaration[0])?.[1] : undefined;
}

export function decodeXml(bytes: Uint8Array) {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  if (bytes[0] === 0x3c && bytes[1] === 0 && bytes[2] === 0x3f && bytes[3] === 0) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0 && bytes[1] === 0x3c && bytes[2] === 0 && bytes[3] === 0x3f) return new TextDecoder("utf-16be").decode(bytes);

  const label = declaredEncoding(bytes);
  let decoder: TextDecoder | undefined;
  try {
    decoder = label ? new TextDecoder(label) : undefined;
  } catch {
    decoder = undefined;
  }
  const encoding = decoder?.encoding ?? "utf-8";
  if (encoding === "windows-1252" && hasHighBytes(bytes)) return strictUtf8(bytes) ?? windows1252.decode(bytes);
  if (!decoder || encoding === "utf-8" || encoding.startsWith("utf-16")) {
    return strictUtf8(bytes) ?? windows1252.decode(bytes);
  }
  return decoder.decode(bytes);
}

const nestedZips = 2;
const blank = new Set([0x09, 0x0a, 0x0d, 0x20]);

function sniff(bytes: Uint8Array): SourceProblem | undefined {
  let start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  while (start < bytes.length && blank.has(bytes[start])) start += 1;
  if (start >= bytes.length) return "empty";
  const head = windows1252.decode(bytes.subarray(start, start + 512)).toLowerCase();
  if (head.startsWith("%pdf-")) return "pdf";
  if (/^(?:<\?xml[^>]*\?>\s*)?(?:<!doctype html|<html[\s>])/.test(head)) return "page";
  return undefined;
}

function baseOf(path: string) {
  return path.split("/").pop() ?? path;
}

function wanted(path: string, extension: RegExp) {
  const base = baseOf(path);
  return extension.test(base) && !base.startsWith("._") && !path.startsWith("__MACOSX/");
}

function readFile(name: string, bytes: Uint8Array, container?: string): Source {
  const problem = bytes.length > maxXmlBytes ? "tooBig" : sniff(bytes);
  return problem ? { name, container, problem } : { name, container, text: decodeXml(bytes) };
}

function readZip(name: string, bytes: Uint8Array, container: string, depth: number): Source[] {
  const tooBig: string[] = [];
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter: (file) => {
        if (!wanted(file.name, /\.xml$/i) && !(depth < nestedZips && wanted(file.name, /\.zip$/i))) return false;
        if (file.originalSize <= maxXmlBytes) return true;
        tooBig.push(file.name);
        return false;
      },
    });
  } catch {
    return [{ name, container: depth > 0 ? container : undefined, problem: "brokenZip" }];
  }
  return [
    ...Object.entries(entries).flatMap(([path, data]) =>
      /\.zip$/i.test(path)
        ? readZip(baseOf(path), data, container, depth + 1).filter((source) => !("problem" in source && source.problem === "emptyZip"))
        : [readFile(baseOf(path), data, container)],
    ),
    ...tooBig.map((path) => ({ name: baseOf(path), container, problem: "tooBig" as const })),
  ];
}

export function readSources(name: string, bytes: Uint8Array): Source[] {
  if (!isZip(bytes)) return [readFile(name, bytes)];
  const sources = readZip(name, bytes, name, 0);
  return sources.length > 0 ? sources : [{ name, problem: "emptyZip" }];
}
