import { readFrames } from "./client";
import type { MediaInfo } from "./types";

export async function videoThumbnail(file: File, info: MediaInfo, signal?: AbortSignal) {
  if (!info.video?.canDecode) return null;
  const width = Math.round(96 * Math.max(1, info.video.width / info.video.height));
  const frames: ImageBitmap[] = [];
  try {
    await readFrames(file, [Math.min(1, info.duration / 4)], width, { signal, onFrame: (_, bitmap) => frames.push(bitmap) });
    const [frame] = frames;
    if (!frame || signal?.aborted) return null;
    const canvas = new OffscreenCanvas(frame.width, frame.height);
    canvas.getContext("2d")?.drawImage(frame, 0, 0);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
    return signal?.aborted ? null : URL.createObjectURL(blob);
  } finally {
    frames.forEach((bitmap) => bitmap.close());
  }
}
