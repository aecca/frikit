import { sourceEncoding } from "~/lib/codecs/types";
import type { Size } from "~/lib/geometry";
import { decodeImage, encodeCanvas, paint, scaleSteps } from "~/lib/image";
import type { CompressLevel } from "~/lib/mupdf/types";
import { copyPagesWithLinks, loadPdf, newPdf, pdfBlob } from "~/lib/pdf-edit";
import { zipBlobs } from "~/lib/zip";
import { withJpegDpi } from "../id-photo/logic";
import { compressToSize } from "../image-compress/logic";
import { imagesToPdf, type PageSettings, type PdfImage, prepareImage } from "../images-to-pdf/logic";
import {
  type Box,
  compressionFloor,
  type Output,
  packZips,
  photoCrop,
  photoSize,
  plainName,
  planDocuments,
  type Planned,
  type Rejection,
  uniqueNames,
  zipRoom,
} from "./logic";
import { maxBytes, type Photo, type Rules } from "./procedures";

export type Source = { id: string; file: File };

export type Change =
  | { kind: "joined"; count: number }
  | { kind: "scanned"; count: number }
  | { kind: "converted" }
  | { kind: "compressed"; from: number }
  | { kind: "cropped"; width: number; height: number }
  | { kind: "renamed"; from: string }
  | { kind: "packed"; names: string[] };

export type Prepared = Output & { id: string; blob: Blob; sources: string[]; changes: Change[] };

type Working = Prepared & { original: Blob };

export type Built = { documents: Working[]; rejected: Rejection[] };

export type Result = { documents: Prepared[]; rejected: Rejection[] };

export type Names = { joined: string; zip: string; plain: string };

export type PdfCompressor = {
  compress: (file: Blob, level: CompressLevel, onProgress: (value: number) => void) => Promise<Uint8Array | null>;
};

type FileOf = (id: string) => File;

const levels: readonly CompressLevel[] = ["recommended", "strong"];
const densityRoom = 32;

function working(id: string, name: string, kind: Output["kind"], blob: Blob, sources: string[], changes: Change[], size?: Size): Working {
  return { id, name, kind, blob, original: blob, size: blob.size, sources, changes, ...size };
}

function release(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

function bytesOf(documents: readonly Working[]) {
  return documents.reduce((sum, document) => sum + document.blob.size, 0);
}

function drawPhoto(bitmap: ImageBitmap, crop: Box, size: Size) {
  const [first, ...rest] = scaleSteps({ width: crop.width, height: crop.height }, size);
  let current = document.createElement("canvas");
  current.width = first.width;
  current.height = first.height;
  const context = current.getContext("2d");
  if (!context) throw new Error("Canvas is not available");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, first.width, first.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, first.width, first.height);
  for (const step of rest) {
    const next = paint(current, step.width, step.height);
    release(current);
    current = next;
  }
  return current;
}

async function bestJpeg(canvas: HTMLCanvasElement, limit: number) {
  const top = await encodeCanvas(canvas, "jpeg", 0.95);
  if (top.size <= limit) return top;
  let low = 0.4;
  let high = 0.95;
  let best: Blob | null = null;
  let smallest = top;
  for (let step = 0; step < 6; step += 1) {
    const quality = (low + high) / 2;
    const blob = await encodeCanvas(canvas, "jpeg", quality);
    if (blob.size < smallest.size) smallest = blob;
    if (blob.size <= limit) {
      best = blob;
      low = quality;
    } else {
      high = quality;
    }
  }
  return best ?? smallest;
}

async function denserJpeg(canvas: HTMLCanvasElement, blob: Blob, floor: number, limit: number) {
  if (blob.size >= floor) return blob;
  const densest = await encodeCanvas(canvas, "jpeg", 1);
  return densest.size > blob.size && densest.size <= limit ? densest : blob;
}

async function fitPhoto(file: File, photo: Photo) {
  const bitmap = await decodeImage(file);
  try {
    const crop = photoCrop(bitmap.width, bitmap.height, photo.ratio);
    const fixed = (photo.width !== undefined && photo.height !== undefined) || photo.shortest !== undefined;
    const limit = maxBytes(photo.max) - densityRoom;
    let size = photoSize(crop, photo);
    for (let attempt = 0; ; attempt += 1) {
      const canvas = drawPhoto(bitmap, crop, size);
      let blob: Blob;
      try {
        blob = await bestJpeg(canvas, limit);
        if (photo.compression) blob = await denserJpeg(canvas, blob, compressionFloor(size, photo.compression), limit);
      } finally {
        release(canvas);
      }
      if (blob.size <= limit || fixed || attempt === 4) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        return { blob: new Blob([photo.dpi ? withJpegDpi(bytes, photo.dpi) : bytes], { type: "image/jpeg" }), ...size };
      }
      const factor = Math.sqrt(limit / blob.size) * 0.95;
      size = { width: Math.max(1, Math.round(size.width * factor)), height: Math.max(1, Math.round(size.height * factor)) };
    }
  } finally {
    bitmap.close();
  }
}

async function toJpeg(file: File) {
  const bitmap = await decodeImage(file);
  try {
    const canvas = paint(bitmap, bitmap.width, bitmap.height, "#ffffff");
    try {
      return await encodeCanvas(canvas, "jpeg", 0.9);
    } finally {
      release(canvas);
    }
  } finally {
    bitmap.close();
  }
}

async function scanPiece(ids: readonly string[], fileOf: FileOf, settings: PageSettings, broken: string[]) {
  const images: PdfImage[] = [];
  const used: string[] = [];
  for (const id of ids) {
    try {
      images.push(await prepareImage(fileOf(id)));
      used.push(id);
    } catch {
      broken.push(id);
    }
  }
  if (images.length === 0) return null;
  const { bytes, skipped } = await imagesToPdf(images, settings);
  for (const index of skipped) broken.push(used[index]);
  const kept = used.filter((_, index) => !skipped.includes(index));
  return kept.length > 0 ? { ids: kept, bytes } : null;
}

async function buildPdf(planned: Extract<Planned, { kind: "pdf" }>, fileOf: FileOf, settings: PageSettings, names: Names, broken: string[]) {
  const [first] = planned.parts;
  if (planned.parts.length === 1 && first.kind === "pdf") {
    const file = fileOf(first.id);
    return working(first.id, planned.name ?? file.name, "pdf", file, [first.id], []);
  }
  const pieces: { ids: string[]; bytes: Uint8Array }[] = [];
  let images: string[] = [];
  const flush = async () => {
    if (images.length === 0) return;
    const piece = await scanPiece(images, fileOf, settings, broken);
    if (piece) pieces.push(piece);
    images = [];
  };
  for (const part of planned.parts) {
    if (part.kind === "image") {
      images.push(part.id);
      continue;
    }
    await flush();
    pieces.push({ ids: [part.id], bytes: new Uint8Array(await fileOf(part.id).arrayBuffer()) });
  }
  await flush();
  const merged = await newPdf();
  const sources: string[] = [];
  for (const piece of pieces) {
    try {
      const source = await loadPdf(piece.bytes);
      const pages = await copyPagesWithLinks(merged, source, source.getPageIndices());
      for (const page of pages) merged.addPage(page);
      sources.push(...piece.ids);
    } catch {
      broken.push(...piece.ids);
    }
  }
  if (sources.length === 0) return null;
  const pdfParts = new Set(planned.parts.filter((part) => part.kind === "pdf").map((part) => part.id));
  if (sources.length === 1 && pdfParts.has(sources[0])) {
    const file = fileOf(sources[0]);
    return working(sources[0], file.name, "pdf", file, sources, []);
  }
  const change: Change = pdfParts.size === 0 ? { kind: "scanned", count: sources.length } : { kind: "joined", count: sources.length };
  return working(sources[0], planned.name ?? `${names.joined}.pdf`, "pdf", pdfBlob(await merged.save()), sources, [change]);
}

async function buildDocument(planned: Planned, procedure: Rules, fileOf: FileOf, settings: PageSettings, names: Names, broken: string[]) {
  if (planned.kind === "pdf") return buildPdf(planned, fileOf, settings, names, broken);
  const file = fileOf(planned.id);
  try {
    if (planned.kind === "photo" && procedure.photo) {
      const { blob, width, height } = await fitPhoto(file, procedure.photo);
      return working(planned.id, planned.name, "photo", blob, [planned.id], [{ kind: "cropped", width, height }], { width, height });
    }
    if (planned.kind === "image" && planned.convert) {
      return working(planned.id, planned.name, "image", await toJpeg(file), [planned.id], [{ kind: "converted" }]);
    }
  } catch {
    broken.push(planned.id);
    return null;
  }
  return working(planned.id, planned.name, planned.kind === "image" ? "image" : "file", file, [planned.id], []);
}

export async function build(
  procedure: Rules,
  sources: readonly Source[],
  names: Names,
  signal: AbortSignal,
  onProgress: (value: number) => void,
): Promise<Built> {
  const files = new Map(sources.map((source) => [source.id, source.file]));
  const fileOf = (id: string) => {
    const file = files.get(id);
    if (!file) throw new Error(`Unknown file ${id}`);
    return file;
  };
  const plan = planDocuments(
    procedure,
    sources.map(({ id, file }) => ({ id, name: file.name, type: file.type, size: file.size })),
  );
  const settings: PageSettings = { size: procedure.country === "MX" ? "letter" : "a4", orientation: "auto", margin: false };
  const rejected = [...plan.rejected];
  const documents: Working[] = [];
  for (const [index, planned] of plan.documents.entries()) {
    signal.throwIfAborted();
    const broken: string[] = [];
    try {
      const document = await buildDocument(planned, procedure, fileOf, settings, names, broken);
      if (document) documents.push(document);
    } catch {
      broken.push(...(planned.kind === "pdf" ? planned.parts.map((part) => part.id) : [planned.id]));
    }
    for (const id of new Set(broken)) rejected.push({ id, name: fileOf(id).name, reason: "broken" });
    onProgress((index + 1) / plan.documents.length);
  }
  return { documents, rejected };
}

export function needsEngine(procedure: Rules, built: Built) {
  const pdfs = built.documents.filter((document) => document.kind === "pdf");
  if (pdfs.length === 0) return false;
  const { perFile, zip, total } = procedure;
  if (perFile && pdfs.some((document) => document.blob.size > maxBytes(perFile))) return true;
  if (zip && pdfs.some((document) => document.blob.size > zipRoom(document.name, maxBytes(zip)))) return true;
  return total !== undefined && bytesOf(built.documents) > maxBytes(total);
}

function replace(document: Working, blob: Blob) {
  if (blob.size >= document.blob.size) return;
  if (!document.changes.some((change) => change.kind === "compressed")) {
    document.changes.push({ kind: "compressed", from: document.original.size });
  }
  document.blob = blob;
}

async function compressPdf(document: Working, level: CompressLevel, engine: PdfCompressor, signal: AbortSignal) {
  signal.throwIfAborted();
  try {
    const result = await engine.compress(document.original, level, () => {});
    signal.throwIfAborted();
    if (result) replace(document, pdfBlob(result));
  } catch (error) {
    if (signal.aborted) throw error;
  }
}

async function shrink(document: Working, limit: number, engine: PdfCompressor | null, signal: AbortSignal) {
  if (document.kind === "pdf") {
    if (!engine) return;
    for (const level of levels) {
      if (document.blob.size <= limit) return;
      await compressPdf(document, level, engine, signal);
    }
    return;
  }
  if (document.kind !== "image") return;
  const encoding = sourceEncoding({ name: document.name, type: document.original.type });
  if (encoding !== "jpeg" && encoding !== "png") return;
  try {
    const fitted = await compressToSize(new File([document.original], document.name, { type: document.original.type }), "original", limit, signal);
    replace(document, fitted.blob);
  } catch (error) {
    if (signal.aborted) throw error;
  }
}

async function fitTotal(documents: Working[], limit: number, engine: PdfCompressor | null, signal: AbortSignal) {
  if (engine) {
    for (const level of levels) {
      const pdfs = documents.filter((document) => document.kind === "pdf").sort((a, b) => b.blob.size - a.blob.size);
      for (const document of pdfs) {
        if (bytesOf(documents) <= limit) return;
        await compressPdf(document, level, engine, signal);
      }
    }
  }
  const excess = bytesOf(documents) - limit;
  const images = documents.filter((document) => document.kind === "image");
  const imageBytes = bytesOf(images);
  if (excess <= 0 || excess >= imageBytes) return;
  for (const document of images) {
    await shrink(document, Math.floor(document.blob.size * (1 - excess / imageBytes)), engine, signal);
  }
}

function renamed(procedure: Rules, documents: readonly Working[], names: Names) {
  const wanted = documents.map((document) => (procedure.plainNames ? plainName(document.name, names.plain) : document.name));
  const unique = uniqueNames(wanted, procedure.plainNames ? "_" : "-");
  return documents.map((document, index): Working => {
    const name = unique[index];
    if (name === document.name) return document;
    return { ...document, name, changes: [...document.changes, { kind: "renamed", from: document.name }] };
  });
}

async function packed(documents: readonly Working[], limit: number, engine: PdfCompressor | null, names: Names, signal: AbortSignal) {
  for (const document of documents) {
    const room = zipRoom(document.name, limit);
    if (document.blob.size > room) await shrink(document, room, engine, signal);
  }
  const groups = packZips(documents.map((document) => ({ name: document.name, size: document.blob.size })), limit);
  const zips: Working[] = [];
  for (const [index, group] of groups.entries()) {
    signal.throwIfAborted();
    const members = group.map((member) => documents[member]);
    const blob = await zipBlobs(members.map((member) => ({ name: member.name, blob: member.blob })));
    const sources = members.flatMap((member) => member.sources);
    const name = groups.length > 1 ? `${names.zip}-${index + 1}.zip` : `${names.zip}.zip`;
    zips.push(working(`zip-${sources[0]}`, name, "zip", blob, sources, [{ kind: "packed", names: members.map((member) => member.name) }]));
  }
  return zips;
}

export async function fit(procedure: Rules, built: Built, engine: PdfCompressor | null, names: Names, signal: AbortSignal): Promise<Result> {
  const documents = built.documents.map((document) => ({ ...document, changes: [...document.changes] }));
  const { perFile, total, zip } = procedure;
  if (perFile) {
    for (const document of documents) await shrink(document, maxBytes(perFile), engine, signal);
  }
  if (total) await fitTotal(documents, maxBytes(total), engine, signal);
  const named = renamed(procedure, documents, names);
  const finished = zip ? await packed(named, maxBytes(zip), engine, names, signal) : named;
  return {
    documents: finished.map(({ original, ...document }) => ({ ...document, size: document.blob.size })),
    rejected: built.rejected,
  };
}
