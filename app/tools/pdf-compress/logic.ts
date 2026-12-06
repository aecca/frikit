import type { CompressLevel } from "~/lib/mupdf/types";

export type Compressed = { before: number; results: Partial<Record<CompressLevel, { length: number } | null>> };

const lightestFirst: CompressLevel[] = ["recommended", "strong"];

export function savedPercent(before: number, after: number) {
  return before > 0 ? Math.max(0, Math.floor((1 - after / before) * 100)) : 0;
}

export function totals(sizes: { before: number; after: number | null }[]) {
  return sizes.reduce<{ before: number; after: number }>(
    (sum, size) => ({ before: sum.before + size.before, after: sum.after + (size.after ?? size.before) }),
    { before: 0, after: 0 },
  );
}

export function limitBytes(value: number | null, unit: "KB" | "MB") {
  return value !== null && value > 0 ? Math.round(value * (unit === "MB" ? 1_000_000 : 1_000)) : null;
}

export function sizeAt(file: Compressed, level: CompressLevel) {
  const result = file.results[level];
  return result === undefined ? undefined : (result?.length ?? file.before);
}

export function fitLevel(files: Compressed[], limit: number): CompressLevel {
  return lightestFirst.find((level) => files.every((file) => (sizeAt(file, level) ?? 0) <= limit)) ?? "strong";
}

export function overLimit(files: Compressed[], level: CompressLevel, limit: number) {
  return files.filter((file) => (sizeAt(file, level) ?? 0) > limit).length;
}
