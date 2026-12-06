import { convertMedia, releaseMedia } from "~/lib/media/client";
import { sourceRate } from "~/lib/media/resample";
import { outputRate, outputRecipe, stageProgress, type Target } from "./logic";
import type { Reply, Request } from "./worker";

function clean(audio: Blob, rate: number, signal: AbortSignal, onProgress: (value: number) => void) {
  return new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const finish = () => {
      worker.terminate();
      signal.removeEventListener("abort", abort);
    };
    const abort = () => {
      finish();
      reject(signal.reason);
    };
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.type === "progress") {
        onProgress(data.value);
        return;
      }
      finish();
      if (data.type === "done") resolve(data.audio);
      else reject(new Error("The noise could not be removed"));
    };
    worker.onerror = (event) => {
      event.preventDefault();
      finish();
      reject(new Error("The worker stopped"));
    };
    worker.postMessage({ audio, rate } satisfies Request);
  });
}

export async function denoise(
  file: File,
  target: Target,
  { signal, onProgress }: { signal: AbortSignal; onProgress: (value: number | null) => void },
) {
  const { file: source } = await convertMedia(
    file,
    { container: "wav", video: false, audio: { codec: "pcm-s16", channels: 1, sampleRate: sourceRate } },
    { signal, onProgress: (value) => onProgress(value === null ? null : stageProgress("read", value)) },
  );
  let cleaned: Blob;
  try {
    cleaned = await clean(source, outputRate(target), signal, (value) => onProgress(stageProgress("clean", value)));
  } finally {
    releaseMedia(source);
  }
  const { file: result } = await convertMedia(new File([cleaned], "audio.wav", { type: "audio/wav" }), outputRecipe(target), {
    signal,
    onProgress: (value) => onProgress(value === null ? null : stageProgress("save", value)),
  });
  return result;
}
