import { cleanImage, kindOf } from "~/lib/metadata";
import { type Encoding, encodings } from "./types";

export async function cleanOriginal(file: Blob, format: Encoding) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const cleaned = kindOf(bytes) === format ? cleanImage(bytes) : undefined;
  return cleaned && new Blob([cleaned], { type: encodings[format].mime });
}
