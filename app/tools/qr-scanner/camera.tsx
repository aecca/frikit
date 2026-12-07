import { cn } from "cn";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { CameraIcon, CameraOffIcon, ScanLineIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { type Code, isConfirmed, nativeCode } from "./logic";
import { ReadError, type Reader } from "./reader";

type Problem = "denied" | "missing" | "busy" | "unsupported" | "failed";
type Status = "idle" | "starting" | "live" | "found" | Problem;

type NativeDetector = { detect(source: HTMLVideoElement): Promise<{ format: string; rawValue: string }[]> };
type NativeDetectorClass = {
  new (options?: { formats: string[] }): NativeDetector;
  getSupportedFormats(): Promise<string[]>;
};
type Detector = { detect: (video: HTMLVideoElement) => Promise<Code[]>; pause: number };

const problems: Problem[] = ["denied", "missing", "busy", "unsupported", "failed"];

const constraints: MediaStreamConstraints = {
  audio: false,
  video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
};

function problemOf(error: unknown): Problem {
  const name = error instanceof Object && "name" in error ? String(error.name) : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "missing";
  if (name === "NotReadableError") return "busy";
  return "failed";
}

async function chooseDetector(reader: () => Reader): Promise<Detector> {
  const Native = (globalThis as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector;
  const formats = Native ? await Native.getSupportedFormats().catch(() => []) : [];
  if (Native && formats.length > 0) {
    const native = new Native({ formats });
    return {
      detect: async (video) => (await native.detect(video).catch(() => [])).map((found) => nativeCode(found.format, found.rawValue)),
      pause: 100,
    };
  }
  return { detect: async (video) => reader().readFrame(await createImageBitmap(video)), pause: 150 };
}

function wait(milliseconds: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, milliseconds);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}

export function Camera({
  reader,
  onFound,
  onImage,
}: {
  reader: () => Reader;
  onFound: (code: Code) => void;
  onImage: () => void;
}) {
  const { app, tools } = useMessages();
  const t = tools["qr-scanner"].camera;
  const video = useRef<HTMLVideoElement>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream>(undefined);
  const generation = useRef(0);
  const detector = useRef<Promise<Detector>>(undefined);
  const resume = useRef(false);
  const [status, setStatus] = useState<Status>("idle");
  const [mirrored, setMirrored] = useState(false);

  function release() {
    generation.current += 1;
    for (const track of stream.current?.getTracks() ?? []) track.stop();
    stream.current = undefined;
    if (video.current) video.current.srcObject = null;
  }

  async function start() {
    release();
    const current = generation.current;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("unsupported");
      return;
    }
    setStatus("starting");
    try {
      const media = await navigator.mediaDevices.getUserMedia(constraints);
      if (current !== generation.current) {
        for (const track of media.getTracks()) track.stop();
        return;
      }
      stream.current = media;
      const [track] = media.getVideoTracks();
      track?.addEventListener("ended", () => {
        if (stream.current !== media) return;
        release();
        setStatus("failed");
      });
      setMirrored(track?.getSettings().facingMode !== "environment");
      const element = video.current;
      if (!element) return;
      element.srcObject = media;
      await element.play();
      if (current === generation.current) setStatus("live");
    } catch (error) {
      if (current !== generation.current) return;
      release();
      setStatus(problemOf(error));
    }
  }

  function stop() {
    release();
    setStatus("idle");
  }

  function freeze(element: HTMLVideoElement) {
    const canvas = still.current;
    if (!canvas || !element.videoWidth) return;
    canvas.width = element.videoWidth;
    canvas.height = element.videoHeight;
    canvas.getContext("2d")?.drawImage(element, 0, 0);
  }

  const found = useEffectEvent(onFound);

  const scan = useEffectEvent(async (signal: AbortSignal) => {
    const { detect, pause } = await (detector.current ??= chooseDetector(reader));
    let previous: Code | undefined;
    while (!signal.aborted) {
      const element = video.current;
      if (!element) return;
      try {
        const [code] = element.readyState >= 2 ? await detect(element) : [];
        if (signal.aborted) return;
        if (code && isConfirmed(code, previous)) {
          freeze(element);
          release();
          setStatus("found");
          found(code);
          return;
        }
        previous = code;
      } catch (error) {
        if (signal.aborted) return;
        if (error instanceof ReadError) {
          release();
          setStatus("failed");
          return;
        }
      }
      await wait(pause, signal);
    }
  });

  const onVisibility = useEffectEvent(() => {
    if (document.hidden) {
      if (!stream.current) return;
      resume.current = true;
      stop();
    } else if (resume.current) {
      resume.current = false;
      void start();
    }
  });

  useEffect(() => {
    if (status !== "live") return;
    const controller = new AbortController();
    void scan(controller.signal);
    return () => controller.abort();
  }, [status]);

  useEffect(() => {
    const listener = () => onVisibility();
    document.addEventListener("visibilitychange", listener);
    return () => {
      document.removeEventListener("visibilitychange", listener);
      release();
    };
  }, []);

  const live = status === "live";
  const problem = problems.find((each) => each === status);

  return (
    <div className="grid content-start gap-4">
      <div
        className={cn(
          "relative grid aspect-square w-full place-items-center overflow-hidden rounded-xl sm:aspect-[4/3]",
          live || status === "found" ? "bg-black" : "bg-muted",
        )}
      >
        <video
          ref={video}
          muted
          playsInline
          aria-hidden
          className={cn("absolute inset-0 size-full object-cover", !live && "invisible", mirrored && "-scale-x-100")}
        />
        <canvas
          ref={still}
          aria-hidden
          className={cn("absolute inset-0 size-full object-cover", status !== "found" && "hidden", mirrored && "-scale-x-100")}
        />
        {live && (
          <div
            aria-hidden
            className="absolute inset-x-[14%] inset-y-[20%] rounded-xl border-2 border-white/90 shadow-[0_0_0_100vmax_rgb(0_0_0/0.3)]"
          />
        )}
        {(status === "idle" || status === "starting") && (
          <div className="relative grid justify-items-center gap-4 px-6 text-center">
            <CameraIcon className="size-8 stroke-[1.5] text-muted-foreground" />
            <MainButton size="lg" disabled={status === "starting"} onClick={start}>
              {status === "starting" ? t.starting : t.start}
            </MainButton>
          </div>
        )}
        {problem && (
          <div role="alert" className="relative grid max-w-sm justify-items-center gap-4 px-6 text-center">
            <CameraOffIcon className="size-8 stroke-[1.5] text-muted-foreground" />
            <p className="text-sm text-pretty text-destructive">{t.problems[problem]}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {problem !== "unsupported" && (
                <Button variant="outline" onClick={start}>
                  {app.retry}
                </Button>
              )}
              <Button variant="outline" onClick={onImage}>
                {t.useImage}
              </Button>
            </div>
          </div>
        )}
      </div>
      {live && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button variant="outline" onClick={stop}>
            {t.stop}
          </Button>
          <p className="text-sm text-muted-foreground">{t.aim}</p>
        </div>
      )}
      {status === "found" && (
        <div>
          <Button variant="outline" onClick={start}>
            <ScanLineIcon />
            {t.again}
          </Button>
        </div>
      )}
    </div>
  );
}
