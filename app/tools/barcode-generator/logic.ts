import type { CreatableBarcodeFormat, WriterOptions } from "zxing-wasm/writer";

export const formats = ["code128", "ean13", "ean8", "upca", "code39", "itf14", "datamatrix", "pdf417"] as const;

export type Format = (typeof formats)[number];

type Spec = { zxing: CreatableBarcodeFormat; label: string; digits?: number; readable: boolean; matrix: boolean };

export const specs: Record<Format, Spec> = {
  code128: { zxing: "Code128", label: "Code 128", readable: true, matrix: false },
  ean13: { zxing: "EAN13", label: "EAN-13", digits: 13, readable: true, matrix: false },
  ean8: { zxing: "EAN8", label: "EAN-8", digits: 8, readable: true, matrix: false },
  upca: { zxing: "UPCA", label: "UPC-A", digits: 12, readable: true, matrix: false },
  code39: { zxing: "Code39", label: "Code 39", readable: true, matrix: false },
  itf14: { zxing: "ITF14", label: "ITF-14", digits: 14, readable: true, matrix: false },
  datamatrix: { zxing: "DataMatrix", label: "Data Matrix", readable: false, matrix: true },
  pdf417: { zxing: "PDF417", label: "PDF417", readable: false, matrix: true },
};

export function isFormat(value: unknown): value is Format {
  return typeof value === "string" && formats.some((format) => format === value);
}

export type Problem =
  | { kind: "empty" }
  | { kind: "digits" }
  | { kind: "length"; digits: number }
  | { kind: "checkDigit"; expected: string }
  | { kind: "characters"; characters: string[] }
  | { kind: "tooLong" }
  | { kind: "failed" };

export type Prepared = { ok: true; value: string; added: boolean } | { ok: false; problem: Problem };

const code39 = /^[0-9A-Z .$/+%-]$/;
const longest = { code128: 256, code39: 86 };

export function checkDigit(digits: string) {
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    const digit = Number(digits[digits.length - 1 - index]);
    sum += index % 2 === 0 ? digit * 3 : digit;
  }
  return String((10 - (sum % 10)) % 10);
}

function unique(characters: string[]) {
  return [...new Set(characters)];
}

function prepareDigits(raw: string, digits: number): Prepared {
  const value = raw.replace(/[\s.-]/g, "");
  if (!value) return { ok: false, problem: { kind: "empty" } };
  if (/\D/.test(value)) return { ok: false, problem: { kind: "digits" } };
  if (value.length === digits - 1) return { ok: true, value: value + checkDigit(value), added: true };
  if (value.length !== digits) return { ok: false, problem: { kind: "length", digits } };
  const expected = checkDigit(value.slice(0, -1));
  if (value.at(-1) !== expected) return { ok: false, problem: { kind: "checkDigit", expected } };
  return { ok: true, value, added: false };
}

export function prepareValue(format: Format, raw: string): Prepared {
  const digits = specs[format].digits;
  if (digits) return prepareDigits(raw, digits);
  const value = format === "code39" ? raw.trim().toUpperCase() : raw.trim();
  if (!value) return { ok: false, problem: { kind: "empty" } };
  const characters = [...value];
  if (format === "code39") {
    const wrong = characters.filter((character) => !code39.test(character));
    if (wrong.length > 0) return { ok: false, problem: { kind: "characters", characters: unique(wrong) } };
    if (characters.length > longest.code39) return { ok: false, problem: { kind: "tooLong" } };
  }
  if (format === "code128") {
    const wrong = characters.filter((character) => (character.codePointAt(0) ?? 0) > 255);
    if (wrong.length > 0) return { ok: false, problem: { kind: "characters", characters: unique(wrong) } };
    if (characters.length > longest.code128) return { ok: false, problem: { kind: "tooLong" } };
  }
  return { ok: true, value, added: false };
}

export function problemOfError(error: string): Problem {
  const code = /\(retval: (\d+)\)/.exec(error)?.[1];
  if (code === "5") return { kind: "tooLong" };
  if (code === "6") return { kind: "characters", characters: [] };
  return { kind: "failed" };
}

export type Drawing = { width: number; height: number; content: string };

const monospace = "OCRB, 'OCR-B', Menlo, Consolas, 'DejaVu Sans Mono', monospace";

export function readDrawing(svg: string): Drawing | undefined {
  const size = /<svg width="(\d+(?:\.\d+)?)" height="(\d+(?:\.\d+)?)"[^>]*>/.exec(svg);
  const start = svg.indexOf("<g");
  const end = svg.lastIndexOf("</g>");
  if (!size || start === -1 || end === -1) return undefined;
  const content = svg
    .slice(start, end + 4)
    .replace('<g id="barcode"', '<g shape-rendering="crispEdges"')
    .replaceAll('font-family="OCRB, monospace"', `font-family="${monospace}"`)
    .replace(/>\s+/g, ">")
    .replace(/\s+</g, "<");
  return { width: Number(size[1]), height: Number(size[2]), content };
}

export function svgMarkup(drawing: Drawing, scale: number) {
  const { width, height, content } = drawing;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">${content}</svg>`;
}

export const pngTargets = [300, 600, 1200] as const;

export type PngTarget = (typeof pngTargets)[number];

export function pngScale(width: number, target: number) {
  return Math.max(1, Math.round(target / width));
}

export type Write = (
  text: string,
  options: WriterOptions,
) => Promise<{ svg: string; error: string }>;

export type Barcode = { ok: true; value: string; added: boolean; drawing: Drawing } | { ok: false; problem: Problem };

export async function createBarcode(write: Write, format: Format, raw: string): Promise<Barcode> {
  const prepared = prepareValue(format, raw);
  if (!prepared.ok) return prepared;
  const spec = specs[format];
  const result = await write(prepared.value, { format: spec.zxing, scale: 1, addHRT: spec.readable, addQuietZones: true });
  if (result.error) return { ok: false, problem: problemOfError(result.error) };
  const drawing = readDrawing(result.svg);
  if (!drawing) return { ok: false, problem: { kind: "failed" } };
  return { ok: true, value: prepared.value, added: prepared.added, drawing };
}

export function fileName(value: string, fallback: string) {
  const name = value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  return name || fallback;
}
