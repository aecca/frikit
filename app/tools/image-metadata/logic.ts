import { encodeImage } from "~/lib/codecs/client";
import { extensionOf, withExtension } from "~/lib/files";
import { imageFormats } from "~/lib/image";
import { cleanImage, inspectImage, type Location, type MetadataKind, type Report } from "~/lib/metadata";
import { formatNumber } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";

const directions: Record<Lang, { north: string; south: string; east: string; west: string }> = {
  es: { north: "N", south: "S", east: "E", west: "O" },
  pt: { north: "N", south: "S", east: "L", west: "O" },
  en: { north: "N", south: "S", east: "E", west: "W" },
};

const jpgQuality = 90;
const cleanable = new Set(["jpg", "jpeg", "jpe", "jfif", "png", "webp", "heic", "heif"]);

export function placeText({ latitude, longitude }: Location, lang: Lang, locale: string) {
  const { north, south, east, west } = directions[lang];
  const part = (value: number, positive: string, negative: string) =>
    `${formatNumber(Math.abs(value), locale, 4)}° ${value < 0 ? negative : positive}`;
  return `${part(latitude, north, south)}, ${part(longitude, east, west)}`;
}

export function readReport(bytes: Uint8Array, name: string): Report {
  const report = inspectImage(bytes);
  return report.status === "unsupported" && cleanable.has(extensionOf(name)) ? { status: "broken" } : report;
}

export function cleanedName(name: string, kind: MetadataKind) {
  return kind === "heif" ? withExtension(name, "jpg") : name;
}

export async function cleanFile(file: Blob, kind: MetadataKind) {
  if (kind === "heif") return (await encodeImage(file, { format: "jpeg", quality: jpgQuality })).blob;
  const bytes = cleanImage(new Uint8Array(await file.arrayBuffer()));
  return bytes && new Blob([bytes], { type: imageFormats[kind].mime });
}
