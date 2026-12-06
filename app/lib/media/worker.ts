import {
  ADTS,
  AdtsOutputFormat,
  ALL_FORMATS,
  type AudioCodec,
  AudioSample,
  AudioSampleSink,
  AudioSampleSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  canEncodeAudio,
  canEncodeVideo,
  Conversion,
  type ConversionAudioOptions,
  type ConversionVideoOptions,
  type DiscardedTrack,
  EncodedAudioPacketSource,
  EncodedPacketSink,
  EncodedVideoPacketSource,
  FLAC,
  FlacOutputFormat,
  Input,
  type InputAudioTrack,
  type InputFormat,
  type InputVideoTrack,
  MATROSKA,
  MkvOutputFormat,
  MovOutputFormat,
  MP3,
  Mp3OutputFormat,
  MP4,
  Mp4OutputFormat,
  OGG,
  OggOutputFormat,
  Output,
  type OutputFormat,
  QTFF,
  Quality,
  StreamTarget,
  type StreamTargetChunk,
  type Target,
  UnsupportedInputFormatError,
  VideoSampleSink,
  VideoSampleSource,
  WAVE,
  WavOutputFormat,
  WEBM,
  WebMOutputFormat,
} from "mediabunny";
import { mapLimit } from "~/lib/limit";
import { clipOffsets, hexOf, joinChannels, joinSampleRate, mixChannels, PacketOrder, Resampler, sameSignature } from "./join";
import { lockPrefix, type MediaMessage, type MediaRequest, storageFolder } from "./protocol";
import {
  type AudioInfo,
  type AudioRecipe,
  type Container,
  containers,
  type Converted,
  evenSize,
  fadeGain,
  findActiveSubtitle,
  type GifSettings,
  type Joined,
  type JoinAudio,
  type JoinRecipe,
  type JoinVideo,
  type MediaInfo,
  type MediaProblem,
  type MediaSignature,
  type Recipe,
  type SubtitleCue,
  type VideoInfo,
  type VideoRecipe,
} from "./types";

type Scope = {
  onmessage: ((event: MessageEvent<MediaRequest>) => void) | null;
  postMessage(message: MediaMessage, transfer?: Transferable[]): void;
};

type SyncAccessHandle = {
  write(data: BufferSource, options: { at: number }): number;
  flush(): void;
  close(): void;
};

const scope = globalThis as unknown as Scope;

class Problem extends Error {
  constructor(readonly problem: MediaProblem) {
    super(problem);
  }
}

function post(message: MediaMessage, transfer: Transferable[] = []) {
  scope.postMessage(message, transfer);
}

function reporter(from = 0, to = 1) {
  let last = 0;
  let sent = -1;
  return (value: number) => {
    const scaled = from + (to - from) * Math.min(1, Math.max(0, value));
    const now = performance.now();
    if (scaled < to && now - last < 100 && scaled - sent < 0.01) return;
    last = now;
    sent = scaled;
    post({ type: "progress", value: scaled });
  };
}

async function open(file: File) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const readable = await input.canRead().catch(() => false);
  if (!readable) {
    input.dispose();
    throw new Problem("unreadable");
  }
  return input;
}

function containerOf(format: InputFormat, hasVideo: boolean): Container | null {
  if (format === MP4) return hasVideo ? "mp4" : "m4a";
  if (format === QTFF) return hasVideo ? "mov" : "m4a";
  if (format === WEBM) return "webm";
  if (format === MATROSKA) return "mkv";
  if (format === MP3) return "mp3";
  if (format === WAVE) return "wav";
  if (format === OGG) return "ogg";
  if (format === FLAC) return "flac";
  if (format === ADTS) return "aac";
  return null;
}

async function duration(input: Input) {
  return (await input.getDurationFromMetadata().catch(() => null)) ?? (await input.computeDuration());
}

async function videoInfo(track: InputVideoTrack): Promise<VideoInfo> {
  const [codec, width, height, rotation, canDecode, hdr, stats, bitrate] = await Promise.all([
    track.getCodec(),
    track.getDisplayWidth(),
    track.getDisplayHeight(),
    track.getRotation(),
    track.canDecode().catch(() => false),
    track.hasHighDynamicRange().catch(() => false),
    track.computePacketStats(90).catch(() => null),
    track.getAverageBitrate().catch(() => null),
  ]);
  const frameRate = stats && Number.isFinite(stats.averagePacketRate) ? stats.averagePacketRate : null;
  return { codec, width, height, rotation, canDecode, hdr, frameRate, bitrate };
}

async function audioInfo(track: InputAudioTrack): Promise<AudioInfo> {
  const [codec, sampleRate, channels, canDecode, bitrate] = await Promise.all([
    track.getCodec(),
    track.getSampleRate(),
    track.getNumberOfChannels(),
    track.canDecode().catch(() => false),
    track.getAverageBitrate().catch(() => null),
  ]);
  return { codec, sampleRate, channels, canDecode, bitrate };
}

async function inspect(file: File): Promise<MediaInfo> {
  const input = await open(file);
  try {
    const [format, video, audio] = await Promise.all([
      input.getFormat(),
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
    ]);
    return {
      format: format.name,
      container: containerOf(format, Boolean(video)),
      duration: await duration(input),
      size: file.size,
      video: video && (await videoInfo(video)),
      audio: audio && (await audioInfo(audio)),
    };
  } finally {
    input.dispose();
  }
}

async function sweep(root: FileSystemDirectoryHandle, session: string) {
  if (!navigator.locks?.query) return;
  const { held = [] } = await navigator.locks.query();
  const alive = new Set(held.map((lock) => lock.name));
  const stale: string[] = [];
  for await (const name of root.keys()) {
    if (name !== session && !alive.has(lockPrefix + name)) stale.push(name);
  }
  await Promise.all(stale.map((name) => root.removeEntry(name, { recursive: true }).catch(() => undefined)));
}

type Sink = { target: Target; streamed: boolean; finish(): Promise<Blob> };

async function storedSink(session: string, container: Container): Promise<Sink | null> {
  const { extension, mimeType } = containers[container];
  try {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(storageFolder, { create: true });
    await sweep(root, session);
    const folder = await root.getDirectoryHandle(session, { create: true });
    const name = `${crypto.randomUUID()}.${extension}`;
    const handle = await folder.getFileHandle(name, { create: true });
    const access = await (handle as unknown as { createSyncAccessHandle(): Promise<SyncAccessHandle> }).createSyncAccessHandle();
    post({ type: "stored", name });
    const writable = new WritableStream<StreamTargetChunk>({
      write(chunk) {
        access.write(chunk.data, { at: chunk.position });
      },
      close() {
        access.flush();
        access.close();
      },
    });
    return {
      target: new StreamTarget(writable, { chunked: true }),
      streamed: true,
      async finish() {
        return new File([await handle.getFile()], name, { type: mimeType });
      },
    };
  } catch {
    return null;
  }
}

async function openSink(session: string, container: Container): Promise<Sink> {
  const stored = await storedSink(session, container);
  if (stored) return stored;
  const target = new BufferTarget();
  return {
    target,
    streamed: false,
    async finish() {
      if (!target.buffer) throw new Problem("failed");
      return new Blob([target.buffer], { type: containers[container].mimeType });
    },
  };
}

function outputFormat(container: Container, streamed: boolean): OutputFormat {
  const fastStart = streamed ? false : "in-memory";
  switch (container) {
    case "mp4":
    case "m4a":
      return new Mp4OutputFormat({ fastStart });
    case "mov":
      return new MovOutputFormat({ fastStart });
    case "webm":
      return new WebMOutputFormat();
    case "mkv":
      return new MkvOutputFormat();
    case "mp3":
      return new Mp3OutputFormat();
    case "wav":
      return new WavOutputFormat();
    case "ogg":
      return new OggOutputFormat();
    case "flac":
      return new FlacOutputFormat();
    case "aac":
      return new AdtsOutputFormat();
  }
}

async function prepareEncoders(container: Container, audio: AudioRecipe) {
  if (container === "mp3" || audio.codec === "mp3") {
    (await import("@mediabunny/mp3-encoder")).registerMp3Encoder();
  }
  const aac = audio.codec === "aac" || container === "aac" || (!audio.codec && ["mp4", "mov", "m4a"].includes(container));
  if (aac && !(await canEncodeAudio("aac").catch(() => false))) {
    (await import("@mediabunny/aac-encoder")).registerAacEncoder();
  }
}

function drawSubtitleOverlay(ctx: OffscreenCanvasRenderingContext2D, text: string, width: number, height: number) {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (lines.length === 0) return;

  const fontSize = Math.max(18, Math.min(54, Math.round(height * 0.044)));
  const lineHeight = Math.round(fontSize * 1.28);
  const padX = Math.round(fontSize * 0.55);
  const padY = Math.round(fontSize * 0.32);
  const bottomMargin = Math.max(18, Math.round(height * 0.06));
  const maxTextWidth = Math.round(width * 0.88);

  ctx.save();
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const widest = Math.min(
    maxTextWidth,
    Math.max(...lines.map((line) => ctx.measureText(line).width)),
  );
  const boxW = Math.min(width - 16, widest + padX * 2);
  const boxH = lines.length * lineHeight + padY * 2;
  const boxX = (width - boxW) / 2;
  const boxY = height - bottomMargin - boxH;
  const radius = Math.min(12, Math.round(fontSize * 0.35));

  ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, radius);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.lineWidth = Math.max(2, Math.round(fontSize * 0.08));
  ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
  lines.forEach((line, index) => {
    const y = boxY + padY + lineHeight * (index + 0.5);
    ctx.strokeText(line, width / 2, y, maxTextWidth);
    ctx.fillText(line, width / 2, y, maxTextWidth);
  });
  ctx.restore();
}

function makeSubtitleProcessor(cues: SubtitleCue[], width: number, height: number): NonNullable<ConversionVideoOptions["process"]> {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d");
  return (sample) => {
    if (!ctx) return sample;
    ctx.clearRect(0, 0, width, height);
    sample.draw(ctx, 0, 0, width, height);
    const active = findActiveSubtitle(cues, sample.timestamp);
    if (active) drawSubtitleOverlay(ctx, active, width, height);
    return canvas;
  };
}

async function videoOptions(video: VideoRecipe, track: InputVideoTrack): Promise<ConversionVideoOptions> {
  const options: ConversionVideoOptions = { codec: video.codec, frameRate: video.frameRate };
  if (video.width) options.width = evenSize(video.width);
  if (video.height) options.height = evenSize(video.height);
  if (options.width && options.height) options.fit = "contain";
  if (video.bitrate) options.quality = new Quality({ bitrate: video.bitrate });
  else if (video.quality) options.quality = new Quality({ quality: video.quality, preferBitrate: true });

  const hasSubtitles = Boolean(video.subtitles && video.subtitles.length > 0);
  if (hasSubtitles) {
    const [displayW, displayH] = await Promise.all([track.getDisplayWidth(), track.getDisplayHeight()]);
    const w = options.width ?? evenSize(displayW);
    const h = options.height ?? evenSize(displayH);
    options.width = w;
    options.height = h;
    options.codec ??= "avc";
    options.process = makeSubtitleProcessor(video.subtitles!, w, h);
  } else if (!options.width && !options.height && video.codec && video.codec !== (await track.getCodec())) {
    const [width, height] = await Promise.all([track.getDisplayWidth(), track.getDisplayHeight()]);
    if (width % 2 || height % 2) {
      options.width = evenSize(width);
      options.height = evenSize(height);
      options.fit = "fill";
    }
  }
  return options;
}

const sampleRates = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000];

function applyFade(sample: AudioSample, length: number, fadeIn: number, fadeOut: number) {
  const frames = sample.numberOfFrames;
  const channels = sample.numberOfChannels;
  const rate = sample.sampleRate;
  const start = sample.timestamp;
  if (start >= fadeIn && start + frames / rate <= length - fadeOut) return sample;
  const data = new Float32Array(frames * channels);
  for (let channel = 0; channel < channels; channel += 1) {
    sample.copyTo(data.subarray(channel * frames, (channel + 1) * frames), { planeIndex: channel, format: "f32-planar" });
  }
  for (let frame = 0; frame < frames; frame += 1) {
    const gain = fadeGain(start + frame / rate, length, fadeIn, fadeOut);
    if (gain === 1) continue;
    for (let channel = 0; channel < channels; channel += 1) data[channel * frames + frame] *= gain;
  }
  sample.close();
  return new AudioSample({ data, format: "f32-planar", numberOfChannels: channels, sampleRate: rate, timestamp: start });
}

async function audioOptions(
  audio: AudioRecipe,
  track: InputAudioTrack,
  length: number,
  keepable: AudioCodec[],
): Promise<ConversionAudioOptions> {
  const source = await track.getCodec();
  const options: ConversionAudioOptions = {
    codec: audio.codec ?? (source && keepable.includes(source) ? source : undefined),
    numberOfChannels: audio.channels,
    sampleRate: audio.sampleRate,
  };
  if (audio.bitrate) {
    options.quality = new Quality(
      audio.codec === "aac" ? { bitrate: audio.bitrate, bitrateMode: "constant" } : { bitrate: audio.bitrate },
    );
  }
  if (audio.codec === "mp3" || audio.codec === "aac") {
    const [channels, rate] = await Promise.all([track.getNumberOfChannels(), track.getSampleRate()]);
    if (!audio.channels && channels > 2) options.numberOfChannels = 2;
    if (!audio.sampleRate && !sampleRates.includes(rate)) options.sampleRate = rate > 44100 ? 48000 : 44100;
  }
  const fadeIn = Math.max(0, audio.fadeIn ?? 0);
  const fadeOut = Math.max(0, audio.fadeOut ?? 0);
  if (fadeIn > 0 || fadeOut > 0) options.process = (sample) => applyFade(sample, length, fadeIn, fadeOut);
  return options;
}

function discardProblem(entry: DiscardedTrack, kind: "video" | "audio"): MediaProblem {
  const decoderMissing = kind === "video" ? typeof VideoDecoder === "undefined" : typeof AudioDecoder === "undefined";
  const encoderMissing = kind === "video" ? typeof VideoEncoder === "undefined" : typeof AudioEncoder === "undefined";
  switch (entry.reason) {
    case "unknown_source_codec":
    case "undecodable_source_codec":
      return decoderMissing ? "browser" : kind === "video" ? "video-codec" : "audio-codec";
    case "no_encodable_target_codec":
      return encoderMissing ? "browser" : "cannot-encode";
    default:
      return "failed";
  }
}

async function convert(file: File, recipe: Recipe, session: string): Promise<Converted> {
  const input = await open(file);
  try {
    const [videoTrack, audioTrack] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
    const holdsVideo = containers[recipe.container].video;
    const keepVideo = holdsVideo && recipe.video !== false && Boolean(videoTrack);
    if (holdsVideo && recipe.video && !videoTrack) throw new Problem("no-video");
    const needsAudio = !keepVideo;
    if (needsAudio && (!audioTrack || recipe.audio === false)) throw new Problem("no-audio");
    const audio = recipe.audio === false ? null : (recipe.audio ?? {});
    if (audio) await prepareEncoders(recipe.container, audio);
    const total = await duration(input);
    const length = (recipe.trim?.end ?? total) - (recipe.trim?.start ?? 0);

    const sink = await openSink(session, recipe.container);
    const output = new Output({ format: outputFormat(recipe.container, sink.streamed), target: sink.target });
    const conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      video: keepVideo ? (track) => videoOptions(recipe.video || {}, track) : { discard: true },
      audio: audio ? (track) => audioOptions(audio, track, length, recipe.exact ? output.format.getSupportedAudioCodecs() : []) : { discard: true },
      trim: recipe.trim,
      copy: recipe.exact ? false : recipe.copyOnly ? { mode: "forced", shiftTolerance: Infinity } : { shiftTolerance: 0.05 },
      showWarnings: false,
    });

    const dropped = (track: InputVideoTrack | InputAudioTrack | null) =>
      track ? conversion.discardedTracks.find((entry) => entry.track === track && entry.reason !== "discarded_by_user") : undefined;
    const videoDropped = keepVideo ? dropped(videoTrack) : undefined;
    if (videoDropped) throw new Problem(discardProblem(videoDropped, "video"));
    const audioDropped = audio ? dropped(audioTrack) : undefined;
    if (audioDropped && needsAudio) throw new Problem(discardProblem(audioDropped, "audio"));
    if (!conversion.isValid) throw new Problem("failed");

    conversion.onProgress = reporter();
    await conversion.execute();
    return { file: await sink.finish(), audioDropped: Boolean(audioDropped) };
  } finally {
    input.dispose();
  }
}

async function decodableVideo(input: Input) {
  const track = await input.getPrimaryVideoTrack();
  if (!track) throw new Problem("no-video");
  if (typeof VideoDecoder === "undefined") throw new Problem("browser");
  if (!(await track.canDecode().catch(() => false))) throw new Problem("video-codec");
  return track;
}

async function waveform(file: File, buckets: number) {
  const input = await open(file);
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Problem("no-audio");
    if (typeof AudioDecoder === "undefined") throw new Problem("browser");
    if (!(await track.canDecode().catch(() => false))) throw new Problem("audio-codec");
    const total = await duration(input);
    const perSecond = buckets / Math.max(total, 0.001);
    const peaks = new Float32Array(buckets);
    let scratch = new Float32Array(0);
    let last = performance.now();
    for await (const sample of new AudioSampleSink(track).samples()) {
      const frames = sample.numberOfFrames;
      if (scratch.length < frames) scratch = new Float32Array(frames);
      const view = scratch.subarray(0, frames);
      const step = perSecond / sample.sampleRate;
      const first = sample.timestamp * perSecond;
      for (let channel = 0; channel < Math.min(2, sample.numberOfChannels); channel += 1) {
        sample.copyTo(view, { planeIndex: channel, format: "f32-planar" });
        for (let frame = 0; frame < frames; frame += 1) {
          const bucket = Math.floor(first + frame * step);
          if (bucket < 0 || bucket >= buckets) continue;
          const value = Math.abs(view[frame]);
          if (value > peaks[bucket]) peaks[bucket] = value;
        }
      }
      const reached = (sample.timestamp + sample.duration) / Math.max(total, 0.001);
      sample.close();
      if (performance.now() - last > 200) {
        last = performance.now();
        post({ type: "peaks", peaks: peaks.slice(), progress: Math.min(1, reached) });
      }
    }
    return peaks;
  } finally {
    input.dispose();
  }
}

async function frames(file: File, times: number[], width: number) {
  const input = await open(file);
  try {
    const track = await decodableVideo(input);
    const sink = new CanvasSink(track, { width: Math.round(width) });
    let index = 0;
    for await (const frame of sink.canvasesAtTimestamps(times)) {
      if (frame) {
        const bitmap = await createImageBitmap(frame.canvas);
        post({ type: "frame", index, bitmap }, [bitmap]);
      }
      index += 1;
    }
    return null;
  } finally {
    input.dispose();
  }
}

async function gif(file: File, settings: GifSettings) {
  const input = await open(file);
  try {
    const track = await decodableVideo(input);
    const count = Math.max(2, Math.floor((settings.end - settings.start) * settings.fps));
    const times = Array.from({ length: count }, (_, index) => settings.start + index / settings.fps);
    const sink = new CanvasSink(track, { width: Math.round(settings.width), poolSize: 1 });
    const progress = reporter(0, 0.7);
    const images: ImageData[] = [];
    let done = 0;
    for await (const frame of sink.canvasesAtTimestamps(times)) {
      done += 1;
      progress(done / count);
      if (!frame) continue;
      const canvas = frame.canvas as OffscreenCanvas;
      const context = canvas.getContext("2d");
      if (!context) throw new Problem("failed");
      images.push(context.getImageData(0, 0, canvas.width, canvas.height));
    }
    if (images.length < 2) throw new Problem("failed");
    post({ type: "progress", value: null });
    const { encode } = await import("gifski-wasm");
    const bytes = await encode({
      frames: images,
      width: images[0].width,
      height: images[0].height,
      fps: settings.fps,
      quality: settings.quality,
    });
    return new Blob([bytes.slice()], { type: "image/gif" });
  } finally {
    input.dispose();
  }
}

async function videoSignature(track: InputVideoTrack) {
  const [config, rotation] = await Promise.all([track.getDecoderConfig().catch(() => null), track.getRotation()]);
  return config ? [config.codec, config.codedWidth, config.codedHeight, rotation, hexOf(config.description)].join("|") : null;
}

async function audioSignature(track: InputAudioTrack) {
  const config = await track.getDecoderConfig().catch(() => null);
  return config ? [config.codec, config.sampleRate, config.numberOfChannels, hexOf(config.description)].join("|") : null;
}

async function signature(file: File): Promise<MediaSignature> {
  const input = await open(file);
  try {
    const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
    const [videoText, audioText] = await Promise.all([video && videoSignature(video), audio && audioSignature(audio)]);
    return { video: videoText, audio: audioText };
  } finally {
    input.dispose();
  }
}

type Clip = { input: Input; video: InputVideoTrack | null; audio: InputAudioTrack | null; start: number; length: number };
type Lane = { step(at: number): Promise<void>; finish(): void };
type Pump = () => Promise<void>;

async function openClip(file: File): Promise<Clip> {
  const input = await open(file);
  try {
    const [video, audio] = await Promise.all([input.getPrimaryVideoTrack(), input.getPrimaryAudioTrack()]);
    const tracks = [video, audio].filter((track) => track !== null);
    const [firsts, ends] = await Promise.all([
      Promise.all(tracks.map((track) => track.getFirstTimestamp())),
      Promise.all(tracks.map((track) => track.computeDuration())),
    ]);
    const start = firsts.length > 0 ? Math.max(0, Math.min(...firsts)) : 0;
    return { input, video, audio, start, length: Math.max(0, Math.max(0, ...ends) - start) };
  } catch (error) {
    input.dispose();
    throw error;
  }
}

function pacer(total: number, lead = 2) {
  const lanes: { at: number; done: boolean; resume: (() => void) | null }[] = [];
  const progress = reporter();
  const slowest = () => Math.min(...lanes.filter((lane) => !lane.done).map((lane) => lane.at));
  const wake = () => {
    for (const lane of lanes) {
      const resume = lane.resume;
      lane.resume = null;
      resume?.();
    }
  };
  return (): Lane => {
    const lane = { at: 0, done: false, resume: null as (() => void) | null };
    lanes.push(lane);
    return {
      async step(at) {
        lane.at = at;
        const reached = slowest();
        if (Number.isFinite(reached) && total > 0) progress(reached / total);
        wake();
        while (lane.at > slowest() + lead) {
          await new Promise<void>((resolve) => {
            lane.resume = resolve;
          });
        }
      },
      finish() {
        lane.done = true;
        wake();
      },
    };
  };
}

async function copyVideo(clips: Clip[], offsets: number[], output: Output, lane: Lane): Promise<Pump> {
  const tracks = clips.map((clip) => clip.video as InputVideoTrack);
  if (!sameSignature(await Promise.all(tracks.map(videoSignature)))) throw new Problem("failed");
  const [codec, config, rotation] = await Promise.all([tracks[0].getCodec(), tracks[0].getDecoderConfig(), tracks[0].getRotation()]);
  if (!codec || !config || !output.format.getSupportedVideoCodecs().includes(codec)) throw new Problem("failed");
  const source = new EncodedVideoPacketSource(codec);
  output.addVideoTrack(source, { rotation });
  return async () => {
    const order = new PacketOrder();
    let meta: EncodedVideoChunkMetadata | undefined = { decoderConfig: config };
    for (const [index, clip] of clips.entries()) {
      const sink = new EncodedPacketSink(tracks[index]);
      const first = await sink.getFirstKeyPacket({ verifyKeyPackets: true });
      if (!first) continue;
      let dropping = false;
      for await (const packet of sink.packets(first, undefined, { verifyKeyPackets: true })) {
        if (packet.timestamp < first.timestamp) continue;
        const key = packet.type === "key";
        if (key) dropping = false;
        const timestamp = offsets[index] + packet.timestamp - clip.start;
        if (dropping || !order.accept(timestamp, key)) {
          dropping ||= key;
          continue;
        }
        await source.add(packet.clone({ timestamp }), meta);
        meta = undefined;
        await lane.step(timestamp);
      }
    }
    source.close();
    lane.finish();
  };
}

async function copyAudio(clips: Clip[], offsets: number[], output: Output, lane: Lane): Promise<Pump> {
  const tracks = clips.map((clip) => clip.audio);
  if (tracks.some((track) => !track)) throw new Problem("failed");
  const present = tracks as InputAudioTrack[];
  if (!sameSignature(await Promise.all(present.map(audioSignature)))) throw new Problem("failed");
  const [codec, config] = await Promise.all([present[0].getCodec(), present[0].getDecoderConfig()]);
  if (!codec || !config || !output.format.getSupportedAudioCodecs().includes(codec)) throw new Problem("failed");
  const source = new EncodedAudioPacketSource(codec);
  output.addAudioTrack(source);
  return async () => {
    let meta: EncodedAudioChunkMetadata | undefined = { decoderConfig: config };
    let reached = 0;
    for (const [index, clip] of clips.entries()) {
      for await (const packet of new EncodedPacketSink(present[index]).packets()) {
        const timestamp = offsets[index] + packet.timestamp - clip.start;
        if (timestamp < 0 || timestamp + packet.duration / 2 < reached) continue;
        await source.add(packet.clone({ timestamp }), meta);
        meta = undefined;
        reached = timestamp + packet.duration;
        await lane.step(timestamp);
      }
    }
    source.close();
    lane.finish();
  };
}

async function encodeVideo(clips: Clip[], offsets: number[], output: Output, recipe: JoinVideo, lane: Lane): Promise<Pump> {
  if (typeof VideoDecoder === "undefined" || typeof VideoEncoder === "undefined") throw new Problem("browser");
  const tracks = clips.map((clip) => clip.video as InputVideoTrack);
  const decodable = await Promise.all(tracks.map((track) => track.canDecode().catch(() => false)));
  if (decodable.includes(false)) throw new Problem("video-codec");
  const width = evenSize(recipe.width);
  const height = evenSize(recipe.height);
  const quality = new Quality({ bitrate: recipe.bitrate });
  const frameRate = recipe.frameRate;
  if (!(await canEncodeVideo(recipe.codec, { width, height, quality, frameRate }).catch(() => false))) {
    throw new Problem("cannot-encode");
  }
  const source = new VideoSampleSource({
    codec: recipe.codec,
    quality,
    sizeChangeBehavior: "contain",
    transform: { width, height, frameRate },
  });
  output.addVideoTrack(source, frameRate ? { frameRate } : {});
  return async () => {
    for (const [index, clip] of clips.entries()) {
      for await (const sample of new VideoSampleSink(tracks[index]).samples()) {
        const timestamp = Math.max(0, offsets[index] + sample.timestamp - clip.start);
        try {
          sample.setTimestamp(timestamp);
          await source.add(sample);
        } finally {
          sample.close();
        }
        await lane.step(timestamp);
      }
    }
    source.close();
    lane.finish();
  };
}

function planesOf(sample: AudioSample) {
  return Array.from({ length: sample.numberOfChannels }, (_, channel) => {
    const plane = new Float32Array(sample.numberOfFrames);
    sample.copyTo(plane, { planeIndex: channel, format: "f32-planar" });
    return plane;
  });
}

class AudioWriter {
  written = 0;

  constructor(
    private source: AudioSampleSource,
    readonly rate: number,
    readonly channels: number,
  ) {}

  async write(planes: Float32Array[], limit: number) {
    const frames = Math.min(planes[0]?.length ?? 0, limit - this.written);
    if (frames <= 0) return;
    const data = new Float32Array(frames * this.channels);
    planes.forEach((plane, channel) => data.set(plane.subarray(0, frames), channel * frames));
    const sample = new AudioSample({
      data,
      format: "f32-planar",
      numberOfChannels: this.channels,
      sampleRate: this.rate,
      timestamp: this.written / this.rate,
    });
    try {
      await this.source.add(sample);
    } finally {
      sample.close();
    }
    this.written += frames;
  }

  async silence(until: number): Promise<void> {
    if (this.written >= until) return;
    const frames = Math.min(until - this.written, this.rate);
    await this.write(Array.from({ length: this.channels }, () => new Float32Array(frames)), until);
    return this.silence(until);
  }
}

async function writeClipAudio(track: InputAudioTrack, from: number, writer: AudioWriter, end: number, lane: Lane) {
  let resampler: Resampler | null = null;
  let layout = "";
  let expected = from;
  for await (const sample of new AudioSampleSink(track).samples()) {
    try {
      const rate = sample.sampleRate;
      if (!resampler || layout !== `${rate}:${sample.numberOfChannels}`) {
        resampler = new Resampler(rate, writer.rate, writer.channels);
        layout = `${rate}:${sample.numberOfChannels}`;
      }
      const shift = Math.round((sample.timestamp - expected) * rate);
      expected = sample.timestamp + sample.numberOfFrames / rate;
      if (shift > 64) await writer.silence(Math.min(end, writer.written + Math.round((shift * writer.rate) / rate)));
      const skip = shift < -64 ? Math.min(sample.numberOfFrames, -shift) : 0;
      if (skip < sample.numberOfFrames) {
        const planes = planesOf(sample).map((plane) => plane.subarray(skip));
        await writer.write(resampler.push(mixChannels(planes, writer.channels)), end);
      }
    } finally {
      sample.close();
    }
    await lane.step(writer.written / writer.rate);
    if (writer.written >= end) break;
  }
}

async function encodeAudio(
  clips: Clip[],
  offsets: number[],
  container: Container,
  output: Output,
  recipe: JoinAudio,
  lane: Lane,
): Promise<Pump> {
  if (typeof AudioDecoder === "undefined") throw new Problem("browser");
  const tracks = clips.map((clip) => clip.audio).filter((track) => track !== null);
  const decodable = await Promise.all(tracks.map((track) => track.canDecode().catch(() => false)));
  if (decodable.includes(false)) throw new Problem("audio-codec");
  const [rates, counts] = await Promise.all([
    Promise.all(tracks.map((track) => track.getSampleRate())),
    Promise.all(tracks.map((track) => track.getNumberOfChannels())),
  ]);
  const sampleRate = joinSampleRate(recipe.codec, rates);
  const numberOfChannels = joinChannels(counts);
  await prepareEncoders(container, { codec: recipe.codec });
  const quality =
    recipe.codec === "pcm-s16"
      ? undefined
      : recipe.bitrate
        ? new Quality(recipe.codec === "aac" ? { bitrate: recipe.bitrate, bitrateMode: "constant" } : { bitrate: recipe.bitrate })
        : new Quality({ quality: "high" });
  if (!(await canEncodeAudio(recipe.codec, { numberOfChannels, sampleRate, quality }).catch(() => false))) {
    throw new Problem(typeof AudioEncoder === "undefined" && recipe.codec !== "mp3" ? "browser" : "cannot-encode");
  }
  const source = new AudioSampleSource({ codec: recipe.codec, quality });
  output.addAudioTrack(source);
  const writer = new AudioWriter(source, sampleRate, numberOfChannels);
  return async () => {
    for (const [index, clip] of clips.entries()) {
      const begin = Math.round(offsets[index] * sampleRate);
      const end = begin + Math.round(clip.length * sampleRate);
      await writer.silence(begin);
      if (clip.audio) await writeClipAudio(clip.audio, clip.start, writer, end, lane);
      await writer.silence(end);
      await lane.step(writer.written / sampleRate);
    }
    source.close();
    lane.finish();
  };
}

async function join(files: File[], recipe: JoinRecipe, session: string): Promise<Joined> {
  const clips: Clip[] = [];
  try {
    await mapLimit(files, 1, async (file) => {
      clips.push(await openClip(file));
    });
    const video = containers[recipe.container].video && recipe.video ? recipe.video : null;
    const audio = recipe.audio && clips.some((clip) => clip.audio) ? recipe.audio : null;
    if (clips.length === 0 || (video && clips.some((clip) => !clip.video))) throw new Problem("no-video");
    if (!video && !audio) throw new Problem("no-audio");
    const { offsets, total } = clipOffsets(
      clips.map((clip) => clip.length),
      recipe.gap,
    );
    const sink = await openSink(session, recipe.container);
    const output = new Output({ format: outputFormat(recipe.container, sink.streamed), target: sink.target });
    const lane = pacer(total);
    const pumps: Pump[] = [];
    if (video) {
      pumps.push(video === "copy" ? await copyVideo(clips, offsets, output, lane()) : await encodeVideo(clips, offsets, output, video, lane()));
    }
    if (audio) {
      pumps.push(
        audio === "copy"
          ? await copyAudio(clips, offsets, output, lane())
          : await encodeAudio(clips, offsets, recipe.container, output, audio, lane()),
      );
    }
    await output.start();
    await Promise.all(pumps.map((pump) => pump()));
    await output.finalize();
    return { file: await sink.finish(), duration: total };
  } finally {
    for (const clip of clips) clip.input.dispose();
  }
}

function problemOf(error: unknown): MediaProblem {
  if (error instanceof Problem) return error.problem;
  if (error instanceof UnsupportedInputFormatError) return "unreadable";
  if (error instanceof DOMException && error.name === "QuotaExceededError") return "no-space";
  return "failed";
}

async function handle(request: MediaRequest) {
  switch (request.type) {
    case "inspect":
      return inspect(request.file);
    case "convert":
      return convert(request.file, request.recipe, request.session);
    case "waveform":
      return waveform(request.file, request.buckets);
    case "frames":
      return frames(request.file, request.times, request.width);
    case "gif":
      return gif(request.file, request.settings);
    case "signature":
      return signature(request.file);
    case "join":
      return join(request.files, request.recipe, request.session);
  }
}

scope.onmessage = async (event) => {
  try {
    post({ type: "done", result: await handle(event.data) });
  } catch (error) {
    post({ type: "error", problem: problemOf(error) });
  }
};
