import { useEffect, useEffectEvent, useRef, useState } from "react";
import { decodeBase64, encodeBytes } from "~/lib/base64";
import { decodeImage } from "~/lib/image";
import { storedValue } from "~/lib/stored";
import { inkFromPhoto, type KeptSignature, photoSide, type Placement, readKeptSignature, signatureImage, type Stroke } from "./logic";

export type Signature = { blob: Blob; width: number; height: number };
export type Placed = { id: string; page: number; spot: Placement };
export type PhotoProblem = "unreadable" | "no-ink";
export type Photo = { id: string; signature?: Signature; problem?: PhotoProblem };
export type Mode = "draw" | "photo";

const kept = storedValue<KeptSignature | null>("frikit:pdf-sign", readKeptSignature, null);

async function readSignaturePhoto(file: File): Promise<Signature | PhotoProblem> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await decodeImage(file);
  } catch {
    return "unreadable";
  }
  const scale = Math.min(1, photoSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const source = document.createElement("canvas");
  source.width = width;
  source.height = height;
  const reader = source.getContext("2d", { willReadFrequently: true });
  if (!reader) {
    bitmap.close();
    return "unreadable";
  }
  reader.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const ink = inkFromPhoto(reader.getImageData(0, 0, width, height).data, width, height);
  if (!ink) return "no-ink";
  const output = document.createElement("canvas");
  output.width = ink.width;
  output.height = ink.height;
  output.getContext("2d")?.putImageData(new ImageData(ink.pixels, ink.width, ink.height), 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, "image/png"));
  return blob ? { blob, width: ink.width, height: ink.height } : "unreadable";
}

async function keptPhoto(signature: Signature): Promise<KeptSignature> {
  const image = encodeBytes(new Uint8Array(await signature.blob.arrayBuffer()), "dataUrl", "image/png");
  return { kind: "photo", image, width: signature.width, height: signature.height };
}

function photoOf(saved: { image: string; width: number; height: number }): Signature | null {
  const decoded = decodeBase64(saved.image);
  return decoded.ok ? { blob: new Blob([decoded.bytes], { type: "image/png" }), width: saved.width, height: saved.height } : null;
}

export function useSignature(onReady: (signature: Signature) => void) {
  const [mode, setMode] = useState<Mode>("draw");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [drawn, setDrawn] = useState<Signature | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const keeping = kept.use() !== null;
  const requested = useRef(strokes);
  const chosen = useRef<string | null>(null);
  const signature = mode === "draw" ? drawn : (photo?.signature ?? null);

  async function showStrokes(next: Stroke[]) {
    setStrokes(next);
    requested.current = next;
    const image = next.length > 0 ? await signatureImage(next) : null;
    if (requested.current !== next) return null;
    setDrawn(image);
    if (image) onReady(image);
    return image;
  }

  function showPhoto(id: string, read: Signature) {
    chosen.current = id;
    setPhoto({ id, signature: read });
    onReady(read);
  }

  async function keep(which: Mode, ready: Signature, lines: Stroke[]) {
    const value: KeptSignature = which === "draw" ? { kind: "draw", strokes: lines } : await keptPhoto(ready);
    if (readKeptSignature(value)) kept.set(value);
  }

  async function draw(next: Stroke[]) {
    const image = await showStrokes(next);
    if (image && kept.get()) await keep("draw", image, next);
  }

  async function choosePhoto(file: File) {
    const id = crypto.randomUUID();
    chosen.current = id;
    setPhoto({ id });
    const read = await readSignaturePhoto(file);
    if (chosen.current !== id) return;
    if (typeof read === "string") {
      setPhoto({ id, problem: read });
      return;
    }
    showPhoto(id, read);
    if (kept.get()) await keep("photo", read, strokes);
  }

  function switchMode(next: Mode) {
    setMode(next);
    const ready = next === "draw" ? drawn : photo?.signature;
    if (!ready) return;
    onReady(ready);
    if (kept.get()) void keep(next, ready, strokes);
  }

  function setKeeping(on: boolean) {
    if (!on) kept.clear();
    else if (signature) void keep(mode, signature, strokes);
  }

  const restore = useEffectEvent(() => {
    const saved = kept.get();
    if (saved?.kind === "draw") void showStrokes(saved.strokes);
    const read = saved?.kind === "photo" ? photoOf(saved) : null;
    if (!read) return;
    setMode("photo");
    showPhoto(crypto.randomUUID(), read);
  });

  useEffect(() => restore(), []);

  return { mode, strokes, photo, signature, keeping, draw, choosePhoto, switchMode, setKeeping };
}
