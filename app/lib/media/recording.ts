export class Stopwatch {
  private total = 0;
  private since: number | null = null;

  start(now: number) {
    if (this.since === null) this.since = now;
  }

  pause(now: number) {
    if (this.since === null) return;
    this.total += now - this.since;
    this.since = null;
  }

  read(now: number) {
    return (this.total + (this.since === null ? 0 : now - this.since)) / 1000;
  }
}

export class Recording {
  private readonly done: Promise<Blob>;
  private readonly recorder: MediaRecorder;
  private readonly watch = new Stopwatch();
  private readonly chunks: Blob[] = [];

  constructor(stream: MediaStream, options: MediaRecorderOptions) {
    this.recorder = new MediaRecorder(stream, options);
    this.recorder.ondataavailable = (event) => {
      if (event.data.size > 0) this.chunks.push(event.data);
    };
    this.done = new Promise((resolve) => {
      this.recorder.onstop = () => resolve(new Blob(this.chunks, { type: this.recorder.mimeType }));
    });
    this.recorder.start(1000);
    this.watch.start(performance.now());
  }

  get paused() {
    return this.recorder.state === "paused";
  }

  elapsed() {
    return this.watch.read(performance.now());
  }

  pause() {
    if (this.recorder.state !== "recording") return;
    this.recorder.pause();
    this.watch.pause(performance.now());
  }

  resume() {
    if (this.recorder.state !== "paused") return;
    this.recorder.resume();
    this.watch.start(performance.now());
  }

  stop() {
    this.watch.pause(performance.now());
    if (this.recorder.state !== "inactive") this.recorder.stop();
    return this.done;
  }
}

export function stopStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function pickType(candidates: readonly string[], supported: (type: string) => boolean) {
  return candidates.find((type) => supported(type)) ?? "";
}

export function extensionOfType(type: string, video: boolean) {
  const essence = type.split(";")[0].trim().toLowerCase();
  if (essence.endsWith("/mp4")) return video ? "mp4" : "m4a";
  if (essence.endsWith("/ogg")) return "ogg";
  return "webm";
}

export function recordingName(prefix: string, date: Date, extension: string) {
  const two = (value: number) => String(value).padStart(2, "0");
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${prefix}-${day}-${two(date.getHours())}${two(date.getMinutes())}.${extension}`;
}
