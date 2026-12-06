import { unzipSync } from "fflate";

export type SourceProblem = "brokenZip" | "emptyZip" | "tooBig";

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

function isXmlEntry(name: string) {
  const base = name.split("/").pop() ?? "";
  return /\.xml$/i.test(base) && !base.startsWith("._") && !name.startsWith("__MACOSX/");
}

export function readSources(name: string, bytes: Uint8Array): Source[] {
  if (!isZip(bytes)) {
    return bytes.length > maxXmlBytes ? [{ name, problem: "tooBig" }] : [{ name, text: decodeXml(bytes) }];
  }
  const tooBig: string[] = [];
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, {
      filter: (file) => {
        if (!isXmlEntry(file.name)) return false;
        if (file.originalSize <= maxXmlBytes) return true;
        tooBig.push(file.name);
        return false;
      },
    });
  } catch {
    return [{ name, problem: "brokenZip" }];
  }
  const sources: Source[] = [
    ...Object.entries(entries).map(([path, data]) => ({ name: path.split("/").pop() ?? path, container: name, text: decodeXml(data) })),
    ...tooBig.map((path) => ({ name: path.split("/").pop() ?? path, container: name, problem: "tooBig" as const })),
  ];
  return sources.length > 0 ? sources : [{ name, problem: "emptyZip" }];
}
