import { zipSync, type Zippable } from "fflate";

const units = ["B", "KB", "MB", "GB"] as const;

export function formatBytes(bytes: number, locale: string) {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${value.toLocaleString(locale, { maximumFractionDigits: digits })}\u00a0${units[unit]}`;
}

export function baseName(filename: string) {
  const dot = filename.lastIndexOf(".");
  return dot > 0 ? filename.slice(0, dot) : filename;
}

export function fileSlug(text: string) {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 80)
    .replace(/^-+|-+$/g, "");
}

export function extensionOf(filename: string) {
  const dot = filename.lastIndexOf(".");
  return dot > 0 ? filename.slice(dot + 1).toLowerCase() : "";
}

export function withExtension(filename: string, extension: string) {
  return `${baseName(filename)}.${extension}`;
}

export function outputName(filename: string, extension: string, suffix: string) {
  const base = baseName(filename);
  return extensionOf(filename) === extension ? `${base}${suffix}.${extension}` : `${base}.${extension}`;
}

export function uniqueNames(names: string[]) {
  const taken = new Set<string>();
  return names.map((name) => {
    const extension = extensionOf(name);
    let candidate = name;
    for (let copy = 2; taken.has(candidate.toLowerCase()); copy += 1) {
      candidate = extension ? `${baseName(name)} (${copy}).${extension}` : `${name} (${copy})`;
    }
    taken.add(candidate.toLowerCase());
    return candidate;
  });
}

export function zipFiles(entries: { name: string; data: Uint8Array }[]) {
  const names = uniqueNames(entries.map((entry) => entry.name));
  const files: Zippable = {};
  entries.forEach((entry, index) => {
    files[names[index]] = [entry.data, { level: 0 }];
  });
  return new Blob([zipSync(files).slice()], { type: "application/zip" });
}

export function moveItem<T>(items: readonly T[], from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return [...items];
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
