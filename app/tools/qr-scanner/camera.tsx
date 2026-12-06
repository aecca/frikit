import { cn } from "cn";
import { CameraIcon, CameraOffIcon, ScanLineIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "~/components/ui/button";
import { ui } from "~/lib/i18n";
import type { Lang } from "~/lib/paths";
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

const texts = {
  es: {
    start: "Activar la cámara",
    starting: "Encendiendo la cámara…",
    stop: "Detener",
    again: "Escanear otro",
    aim: "Apunta la cámara al código.",
    useImage: "Usar una imagen",
    problems: {
      denied: "Tu navegador bloqueó la cámara. Permite el acceso y vuelve a intentarlo.",
      missing: "No encontramos una cámara en este equipo.",
      busy: "Otra aplicación está usando la cámara. Ciérrala y vuelve a intentarlo.",
      unsupported: "Tu navegador no deja usar la cámara en esta página.",
      failed: "No se pudo usar la cámara. Vuelve a intentarlo.",
    },
  },
  pt: {
    start: "Ativar a câmera",
    starting: "Ligando a câmera…",
    stop: "Parar",
    again: "Escanear outro",
    aim: "Aponte a câmera para o código.",
    useImage: "Usar uma imagem",
    problems: {
      denied: "Seu navegador bloqueou a câmera. Permita o acesso e tente de novo.",
      missing: "Não encontramos uma câmera neste aparelho.",
      busy: "Outro aplicativo está usando a câmera. Feche-o e tente de novo.",
      unsupported: "Seu navegador não permite usar a câmera nesta página.",
      failed: "Não foi possível usar a câmera. Tente de novo.",
    },
  },
  en: {
    start: "Turn on camera",
    starting: "Turning on the camera…",
    stop: "Stop",
    again: "Scan another",
    aim: "Point the camera at the code.",
    useImage: "Use an image",
    problems: {
      denied: "Your browser blocked the camera. Allow access and try again.",
      missing: "We couldn't find a camera on this device.",
      busy: "Another app is using the camera. Close it and try again.",
      unsupported: "Your browser doesn't allow the camera on this page.",
      failed: "The camera couldn't be used. Try again.",
    },
  },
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

export function Camera({
  lang,
  reader,
  onFound,
  onImage,
}: {
  lang: Lang;
  reader: () => Reader;
  onFound: (code: Code) => void;
  onImage: () => void;
}) {
  const t = texts[lang];
  const video = useRef<HTMLVideoElement>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream>(undefined);
  const generation = useRef(0);
  const detector = useRef<Promise<Detector>>(undefined);
  const resume = useRef(false);
  const found = useRef(onFound);
  const [status, setStatus] = useState<Status>("idle");
  const [mirrored, setMirrored] = useState(false);
  found.current = onFound;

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

  useEffect(() => {
    if (status !== "live") return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let previous: Code | undefined;
    const chosen = (detector.current ??= chooseDetector(reader));
    const tick = async () => {
      const { detect, pause } = await chosen;
      const element = video.current;
      if (!active || !element) return;
      try {
        const [code] = element.readyState >= 2 ? await detect(element) : [];
        if (!active) return;
        if (code && isConfirmed(code, previous)) {
          freeze(element);
          release();
          setStatus("found");
          found.current(code);
          return;
        }
        previous = code;
      } catch (error) {
        if (!active) return;
        if (error instanceof ReadError) {
          release();
          setStatus("failed");
          return;
        }
      }
      timer = setTimeout(tick, pause);
    };
    void tick();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [status, reader]);

  useEffect(() => {
    function onVisibility() {
      if (document.hidden) {
        if (!stream.current) return;
        resume.current = true;
        stop();
      } else if (resume.current) {
        resume.current = false;
        void start();
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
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
            <Button size="lg" disabled={status === "starting"} onClick={start}>
              {status === "starting" ? t.starting : t.start}
            </Button>
          </div>
        )}
        {problem && (
          <div role="alert" className="relative grid max-w-sm justify-items-center gap-4 px-6 text-center">
            <CameraOffIcon className="size-8 stroke-[1.5] text-muted-foreground" />
            <p className="text-sm text-pretty text-destructive">{t.problems[problem]}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {problem !== "unsupported" && (
                <Button variant="outline" onClick={start}>
                  {ui[lang].retry}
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
