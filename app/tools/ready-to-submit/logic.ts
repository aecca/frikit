import type { Country } from "~/lib/country";
import { baseName, extensionOf } from "~/lib/files";
import { parseNumber } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Amount, maxBytes, minBytes, type Photo, type ProcedureId, procedureIds, procedures, type Rules } from "./procedures";

export type InputFile = { id: string; name: string; type: string; size: number };

export type Part = { kind: "pdf" | "image"; id: string };

export type Planned =
  | { kind: "pdf"; parts: Part[]; name: string | null }
  | { kind: "image"; id: string; convert: boolean; name: string }
  | { kind: "file"; id: string; name: string }
  | { kind: "photo"; id: string; name: string };

export type Rejection = { id: string; name: string; reason: "format" | "notPhoto" | "onePhoto" | "broken" };

export type Plan = { documents: Planned[]; rejected: Rejection[]; joined: "single" | "count" | null };

export type OutputKind = "pdf" | "image" | "file" | "photo" | "zip";

export type Output = { name: string; size: number; kind: OutputKind; width?: number; height?: number };

export type Issue =
  | { kind: "format" }
  | { kind: "perFile"; limit: Amount }
  | { kind: "zip"; limit: Amount }
  | { kind: "photoSize"; width: number; height: number }
  | { kind: "photoSquare"; min: number; max: number }
  | { kind: "compression"; ratio: number }
  | { kind: "photoMin"; limit: Amount }
  | { kind: "photoMax"; limit: Amount }
  | { kind: "name" };

export type SetIssue = { kind: "files"; limit: number } | { kind: "total"; limit: Amount };

export type Box = { x: number; y: number; width: number; height: number };

const imageExtensions = new Set(["jpg", "jpeg", "png", "webp", "gif", "avif", "bmp", "heic", "heif", "tif", "tiff"]);

export function kindOf(file: Pick<InputFile, "name" | "type">) {
  const extension = extensionOf(file.name);
  if (extension === "pdf" || file.type === "application/pdf") return "pdf";
  if (imageExtensions.has(extension) || file.type.startsWith("image/")) return "image";
  return "other";
}

function photoName(name: string, photo: Photo) {
  const size = photo.width !== undefined && photo.height !== undefined ? `-${photo.width}x${photo.height}` : "";
  return `${baseName(name)}${size}.jpg`;
}

export function planDocuments(procedure: Rules, inputs: readonly InputFile[]): Plan {
  const rejected: Rejection[] = [];
  const photo = procedure.photo;
  if (photo) {
    const chosen = inputs.find((input) => kindOf(input) === "image");
    for (const input of inputs) {
      if (input !== chosen) rejected.push({ id: input.id, name: input.name, reason: kindOf(input) === "image" ? "onePhoto" : "notPhoto" });
    }
    return { documents: chosen ? [{ kind: "photo", id: chosen.id, name: photoName(chosen.name, photo) }] : [], rejected, joined: null };
  }

  const allows = (extension: string) => procedure.formats.includes(extension);
  const documents: Planned[] = [];
  let scans: Extract<Planned, { kind: "pdf" }> | null = null;
  for (const input of inputs) {
    const kind = kindOf(input);
    const extension = extensionOf(input.name);
    if (kind === "pdf") {
      documents.push({ kind: "pdf", parts: [{ kind: "pdf", id: input.id }], name: input.name });
    } else if (kind === "image" && allows(extension)) {
      documents.push({ kind: "image", id: input.id, convert: false, name: input.name });
    } else if (kind === "image" && allows("jpg")) {
      documents.push({ kind: "image", id: input.id, convert: true, name: `${baseName(input.name)}.jpg` });
    } else if (kind === "image" && scans) {
      scans.parts.push({ kind: "image", id: input.id });
      scans.name = null;
    } else if (kind === "image") {
      const scan: Extract<Planned, { kind: "pdf" }> = { kind: "pdf", parts: [{ kind: "image", id: input.id }], name: `${baseName(input.name)}.pdf` };
      documents.push(scan);
      if (!procedure.separate) scans = scan;
    } else if (allows(extension)) {
      documents.push({ kind: "file", id: input.id, name: input.name });
    } else {
      rejected.push({ id: input.id, name: input.name, reason: "format" });
    }
  }

  const pdfs = documents.filter((document) => document.kind === "pdf");
  const join = (group: typeof pdfs): Planned => ({ kind: "pdf", parts: group.flatMap((document) => document.parts), name: null });
  if (procedure.single && pdfs.length > 1) {
    return { documents: [join(pdfs), ...documents.filter((document) => document.kind !== "pdf")], rejected, joined: "single" };
  }
  const limit = procedure.files;
  if (limit === undefined || procedure.separate || documents.length <= limit || pdfs.length < documents.length) {
    return { documents, rejected, joined: null };
  }
  return { documents: [...pdfs.slice(0, limit - 1), join(pdfs.slice(limit - 1))], rejected, joined: "count" };
}

export function sourcesOf(document: Planned) {
  return document.kind === "pdf" ? document.parts.map((part) => part.id) : [document.id];
}

export function isPlainName(name: string) {
  return /^[A-Za-z0-9_]+(\.[A-Za-z0-9]+)?$/.test(name);
}

export function plainName(name: string, fallback: string) {
  const extension = extensionOf(name);
  const base = baseName(name)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\s-]+/g, "_")
    .replace(/[^A-Za-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return `${base || fallback}${extension ? `.${extension}` : ""}`;
}

export function uniqueNames(names: readonly string[], separator = "-") {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const key = name.toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    if (count === 1) return name;
    const extension = extensionOf(name);
    return `${baseName(name)}${separator}${count}${extension ? `.${extension}` : ""}`;
  });
}

export function compressionFloor(size: { width: number; height: number }, ratio: number) {
  return Math.ceil((size.width * size.height * 3) / ratio);
}

function squareIn(output: Output, min: number, max: number) {
  const { width, height } = output;
  return width !== undefined && width === height && width >= min && width <= max;
}

export function outputIssues(procedure: Rules, output: Output): Issue[] {
  const issues: Issue[] = [];
  if (output.kind === "zip") {
    if (procedure.zip && output.size > maxBytes(procedure.zip)) issues.push({ kind: "zip", limit: procedure.zip });
  } else if (!procedure.formats.includes(extensionOf(output.name))) {
    issues.push({ kind: "format" });
  }
  if (procedure.perFile && output.size > maxBytes(procedure.perFile)) issues.push({ kind: "perFile", limit: procedure.perFile });
  const photo = procedure.photo;
  if (photo && output.kind === "photo") {
    if (photo.width !== undefined && photo.height !== undefined && (output.width !== photo.width || output.height !== photo.height)) {
      issues.push({ kind: "photoSize", width: photo.width, height: photo.height });
    }
    const square = squareRange(photo);
    if (square && !squareIn(output, square.min, square.max)) issues.push({ kind: "photoSquare", ...square });
    if (photo.compression && output.width && output.height) {
      if (output.size < compressionFloor({ width: output.width, height: output.height }, photo.compression)) {
        issues.push({ kind: "compression", ratio: photo.compression });
      }
    }
    if (photo.min && output.size < minBytes(photo.min)) issues.push({ kind: "photoMin", limit: photo.min });
    if (output.size > maxBytes(photo.max)) issues.push({ kind: "photoMax", limit: photo.max });
  }
  if (procedure.plainNames && !isPlainName(output.name)) issues.push({ kind: "name" });
  return issues;
}

export function setIssues(procedure: Rules, outputs: readonly Output[]): SetIssue[] {
  const issues: SetIssue[] = [];
  if (procedure.files !== undefined && outputs.length > procedure.files) issues.push({ kind: "files", limit: procedure.files });
  const total = outputs.reduce((sum, output) => sum + output.size, 0);
  if (procedure.total && total > maxBytes(procedure.total)) issues.push({ kind: "total", limit: procedure.total });
  return issues;
}

const encoder = new TextEncoder();
const zipEnd = 22;

export function zipCost(file: { name: string; size: number }) {
  return file.size + 76 + 2 * encoder.encode(file.name).length;
}

export function zipRoom(name: string, limit: number) {
  return limit - zipEnd - zipCost({ name, size: 0 });
}

export function packZips(files: readonly { name: string; size: number }[], limit: number) {
  const order = files.map((_, index) => index).sort((a, b) => files[b].size - files[a].size || a - b);
  const bins: { indices: number[]; size: number }[] = [];
  for (const index of order) {
    const cost = zipCost(files[index]);
    const bin = bins.find((candidate) => candidate.size + cost <= limit);
    if (bin) {
      bin.indices.push(index);
      bin.size += cost;
    } else {
      bins.push({ indices: [index], size: zipEnd + cost });
    }
  }
  return bins.map((bin) => bin.indices.sort((a, b) => a - b));
}

export function photoCrop(width: number, height: number, [across, down]: readonly [number, number]): Box {
  const ratio = across / down;
  if (width / height > ratio) {
    const cropped = Math.round(height * ratio);
    return { x: Math.round((width - cropped) / 2), y: 0, width: cropped, height };
  }
  const cropped = Math.round(width / ratio);
  return { x: 0, y: Math.round((height - cropped) / 4), width, height: cropped };
}

export function photoSize(crop: { width: number; height: number }, photo: Photo) {
  if (photo.width !== undefined && photo.height !== undefined) return { width: photo.width, height: photo.height };
  const shortest = Math.min(crop.width, crop.height);
  const longest = Math.max(crop.width, crop.height);
  const fitted = Math.min(1, (photo.longest ?? longest) / longest);
  const scale = photo.shortest === undefined ? fitted : Math.min(photo.shortest / shortest, (photo.longest ?? Infinity) / longest);
  return { width: Math.max(1, Math.round(crop.width * scale)), height: Math.max(1, Math.round(crop.height * scale)) };
}

export function formatSize(bytes: number, locale: string) {
  const kilobytes = bytes < 1_000_000;
  const value = kilobytes ? bytes / 1_000 : bytes / 1_000_000;
  const digits = kilobytes && value >= 100 ? 0 : 1;
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: digits, roundingMode: "ceil" }).format(value);
  return `${number} ${kilobytes ? "KB" : "MB"}`;
}

export function formatAmount(amount: Amount, locale: string) {
  return `${new Intl.NumberFormat(locale).format(amount.value)} ${amount.unit}`;
}

export type Requirement =
  | { kind: "formats"; formats: readonly string[] }
  | { kind: "photoPixels"; width: number; height: number }
  | { kind: "photoRatio"; ratio: readonly [number, number] }
  | { kind: "photoSquare"; min: number; max: number }
  | { kind: "photoWeight"; min?: Amount; max: Amount }
  | { kind: "compression"; ratio: number }
  | { kind: "dpi"; dpi: number }
  | { kind: "single" }
  | { kind: "zip"; limit: Amount }
  | { kind: "perFile"; limit: Amount }
  | { kind: "files"; limit: number }
  | { kind: "total"; limit: Amount }
  | { kind: "plainNames" };

function squareRange(photo: Photo) {
  const [across, down] = photo.ratio;
  if (across !== down || photo.shortest === undefined || photo.longest === undefined) return null;
  return { min: photo.shortest, max: photo.longest };
}

function photoShape(photo: Photo): Requirement {
  if (photo.width !== undefined && photo.height !== undefined) return { kind: "photoPixels", width: photo.width, height: photo.height };
  const square = squareRange(photo);
  return square ? { kind: "photoSquare", ...square } : { kind: "photoRatio", ratio: photo.ratio };
}

export function requirementsOf(procedure: Rules): Requirement[] {
  const { photo } = procedure;
  const list: Requirement[] = [{ kind: "formats", formats: procedure.formats }];
  if (photo) {
    list.push(photoShape(photo));
    list.push({ kind: "photoWeight", min: photo.min, max: photo.max });
    if (photo.compression) list.push({ kind: "compression", ratio: photo.compression });
    if (photo.dpi) list.push({ kind: "dpi", dpi: photo.dpi });
  }
  if (procedure.single) list.push({ kind: "single" });
  if (procedure.zip) list.push({ kind: "zip", limit: procedure.zip });
  if (procedure.perFile) list.push({ kind: "perFile", limit: procedure.perFile });
  if (procedure.files !== undefined) list.push({ kind: "files", limit: procedure.files });
  if (procedure.total) list.push({ kind: "total", limit: procedure.total });
  if (procedure.plainNames) list.push({ kind: "plainNames" });
  return list;
}

export function isMet(requirement: Requirement, outputs: readonly Output[], issues: readonly Issue[], set: readonly SetIssue[]) {
  const has = (...kinds: Issue["kind"][]) => issues.some((issue) => kinds.includes(issue.kind));
  switch (requirement.kind) {
    case "formats":
      return !has("format");
    case "photoPixels":
      return !has("photoSize");
    case "photoSquare":
      return !has("photoSquare");
    case "photoWeight":
      return !has("photoMin", "photoMax");
    case "compression":
      return !has("compression");
    case "single":
      return outputs.length <= 1;
    case "zip":
      return !has("zip");
    case "perFile":
      return !has("perFile");
    case "files":
      return !set.some((issue) => issue.kind === "files");
    case "total":
      return !set.some((issue) => issue.kind === "total");
    case "plainNames":
      return !has("name");
    case "photoRatio":
    case "dpi":
      return true;
  }
}

const formatLabels: Record<string, string> = {
  doc: "Word",
  docx: "Word",
  xls: "Excel",
  xlsx: "Excel",
  ppt: "PowerPoint",
  pptx: "PowerPoint",
  jpeg: "JPG",
  tif: "TIFF",
};

export function formatNames(formats: readonly string[]) {
  return [...new Set(formats.map((format) => formatLabels[format] ?? format.toUpperCase()))];
}

export function sourceLabels(urls: readonly string[]) {
  const hosts = urls.map((url) => new URL(url).hostname.replace(/^www\./, "").split(".").slice(-3).join("."));
  return hosts.map((host, index) => {
    const count = hosts.slice(0, index).filter((other) => other === host).length;
    return count > 0 ? `${host} (${count + 1})` : host;
  });
}

const fallbackProcedures: Record<Lang, ProcedureId> = { es: "pe-sunat-mesa-partes", pt: "br-receita-ecac", en: "pe-sunat-mesa-partes" };

export function defaultProcedure(country: Country | null, lang: Lang): ProcedureId {
  return procedureIds.find((id) => procedures[id].country === country) ?? fallbackProcedures[lang];
}

export type CustomFormat = "pdf" | "jpg";

export type CustomMeasure = "px" | "cm";

export type CustomInput = {
  format: CustomFormat;
  weight: string;
  unit: Amount["unit"];
  width: string;
  height: string;
  measure: CustomMeasure;
  dpi: string;
};

export type CustomProblem = "weight" | "size" | "pixels" | "dpi";

export type Custom = { rules: Rules; problem: null } | { rules: null; problem: CustomProblem };

export const customLimits = { pixels: { min: 16, max: 8000 }, dpi: { min: 72, max: 1200 } };

export const blankCustom: CustomInput = { format: "pdf", weight: "2", unit: "MB", width: "", height: "", measure: "px", dpi: "300" };

const centimetersPerInch = 2.54;

function failed(problem: CustomProblem): Custom {
  return { rules: null, problem };
}

function positive(text: string, locale: string) {
  const value = parseNumber(text, locale);
  return value !== null && Number.isFinite(value) && value > 0 ? value : null;
}

function customPhoto(input: CustomInput, max: Amount, locale: string): Custom {
  const width = positive(input.width, locale);
  const height = positive(input.height, locale);
  if (width === null || height === null) return failed("size");
  const dpiText = input.dpi.trim();
  const dpi = dpiText === "" ? null : parseNumber(dpiText, locale);
  const { min: lowestDpi, max: highestDpi } = customLimits.dpi;
  if ((dpi === null && input.measure === "cm") || (dpi !== null && (!Number.isInteger(dpi) || dpi < lowestDpi || dpi > highestDpi))) {
    return failed("dpi");
  }
  const toPixels = (value: number) => (input.measure === "px" ? value : Math.round((value / centimetersPerInch) * (dpi ?? 0)));
  const pixels = { width: toPixels(width), height: toPixels(height) };
  const { min, max: most } = customLimits.pixels;
  const fits = (value: number) => Number.isInteger(value) && value >= min && value <= most;
  if (!fits(pixels.width) || !fits(pixels.height)) return failed("pixels");
  const photo: Photo = { ratio: [pixels.width, pixels.height], ...pixels, max, ...(dpi === null ? {} : { dpi }) };
  return { rules: { formats: ["jpg", "jpeg"], photo }, problem: null };
}

export function readCustom(input: CustomInput, locale: string): Custom {
  const weight = positive(input.weight, locale);
  if (weight === null) return failed("weight");
  const max: Amount = { value: weight, unit: input.unit };
  if (input.format === "pdf") return { rules: { formats: ["pdf"], perFile: max }, problem: null };
  if (input.width.trim() === "" && input.height.trim() === "") return { rules: { formats: ["jpg", "jpeg"], perFile: max }, problem: null };
  return customPhoto(input, max, locale);
}
