import { useRef, useState } from "react";
import { decodeImage } from "~/lib/image";
import { inkFromPhoto, type Placement, signatureImage, type Stroke } from "./logic";

export type Signature = { blob: Blob; width: number; height: number };
export type Placed = { id: string; page: number; spot: Placement };
export type PhotoProblem = "unreadable" | "no-ink";
export type Photo = { id: string; signature?: Signature; problem?: PhotoProblem };
export type Mode = "draw" | "photo";

const photoSide = 1600;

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

export function useSignature(onReady: (signature: Signature) => void) {
  const [mode, setMode] = useState<Mode>("draw");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [drawn, setDrawn] = useState<Signature | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const requested = useRef(strokes);
  const chosen = useRef<string | null>(null);
  const signature = mode === "draw" ? drawn : (photo?.signature ?? null);

  async function draw(next: Stroke[]) {
    setStrokes(next);
    requested.current = next;
    const image = next.length > 0 ? await signatureImage(next) : null;
    if (requested.current !== next) return;
    setDrawn(image);
    if (image) onReady(image);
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
    setPhoto({ id, signature: read });
    onReady(read);
  }

  function switchMode(next: Mode) {
    setMode(next);
    const ready = next === "draw" ? drawn : photo?.signature;
    if (ready) onReady(ready);
  }

  return { mode, strokes, photo, signature, draw, choosePhoto, switchMode };
}
