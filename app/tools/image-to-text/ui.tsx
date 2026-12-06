import { DownloadIcon, ImageOffIcon, RotateCwIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { FileDrop } from "~/components/file-drop";
import { JobProgress } from "~/components/job-progress";
import { ModelStatus } from "~/components/model-status";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { previewOf, usePreviews } from "~/lib/codecs/thumbnail";
import { isHeif } from "~/lib/codecs/types";
import { saveBlob } from "~/lib/download";
import { decodeImage } from "~/lib/image";
import { useModel } from "~/lib/model";
import type { Lang } from "~/lib/paths";
import { nextTurn, textName } from "./logic";
import { downloadSize, openReader } from "./reader";

type Picture = { file: File; url?: string; turns: number };
type Reading =
  | { state: "waiting" }
  | { state: "reading"; done: number; total: number }
  | { state: "done"; found: boolean }
  | { state: "unreadable" }
  | { state: "failed" };

const texts = {
  es: {
    rotate: "Girar",
    preview: "Imagen elegida",
    reading: "Leyendo el texto…",
    unreadable: "No se pudo abrir esta imagen.",
    failed: "No se pudo leer el texto de esta imagen.",
    empty: "No encontramos texto en esta imagen. Si está de lado, gírala.",
    text: "Texto encontrado",
    ready: "Texto listo.",
    download: "Descargar .txt",
  },
  pt: {
    rotate: "Girar",
    preview: "Imagem escolhida",
    reading: "Lendo o texto…",
    unreadable: "Não foi possível abrir esta imagem.",
    failed: "Não foi possível ler o texto desta imagem.",
    empty: "Não encontramos texto nesta imagem. Se ela estiver de lado, gire.",
    text: "Texto encontrado",
    ready: "Texto pronto.",
    download: "Baixar .txt",
  },
  en: {
    rotate: "Rotate",
    preview: "Chosen image",
    reading: "Reading the text…",
    unreadable: "This image could not be opened.",
    failed: "The text in this image could not be read.",
    empty: "No text found in this image. If it's sideways, rotate it.",
    text: "Text found",
    ready: "Text ready.",
    download: "Download .txt",
  },
};

export default function ImageToText({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const [picture, setPicture] = useState<Picture>();
  const [reading, setReading] = useState<Reading>({ state: "waiting" });
  const [text, setText] = useState("");
  const reader = useModel({ open: openReader, size: downloadSize, needed: picture?.url !== undefined });
  const { model } = reader;
  const job = useRef(0);
  const previews = usePreviews();

  useEffect(() => {
    if (model.state === "ready" && picture && reading.state === "waiting") void read(picture);
  }, [model.state, picture, reading.state]);

  async function read(target: Picture) {
    const engine = reader.engine.current;
    if (!engine) return;
    const ticket = ++job.current;
    setReading({ state: "reading", done: 0, total: 0 });
    const result = await engine.read(target.file, target.turns, (done, total) => {
      if (job.current === ticket) setReading({ state: "reading", done, total });
    });
    if (job.current !== ticket) return;
    if ("text" in result) {
      setText(result.text);
      setReading({ state: "done", found: result.text.length > 0 });
    } else setReading({ state: result.problem });
  }

  async function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    const ticket = ++job.current;
    const url = await previewUrl(file);
    if (job.current !== ticket) {
      previews.release(url);
      return;
    }
    previews.release(picture?.url);
    setPicture({ file, url, turns: 0 });
    setText("");
    setReading(url ? { state: "waiting" } : { state: "unreadable" });
  }

  async function previewUrl(file: File) {
    const image = await decodeImage(file).catch(() => undefined);
    if (!image) return undefined;
    try {
      return isHeif(file) ? previews.track(await previewOf(image)) : previews.track(file);
    } catch {
      return undefined;
    } finally {
      image.close();
    }
  }

  function rotate() {
    if (!picture) return;
    job.current += 1;
    setPicture({ ...picture, turns: nextTurn(picture.turns) });
    setText("");
    setReading({ state: "waiting" });
  }

  function cancel() {
    job.current += 1;
    reader.stop();
    previews.release(picture?.url);
    setPicture(undefined);
    setText("");
    setReading({ state: "waiting" });
  }

  if (!picture) {
    return (
      <div className="grid gap-3">
        <FileDrop lang={lang} kind="image" onFiles={choose} />
        <ModelStatus lang={lang} model={model} size={reader.size} onRetry={reader.retry} />
      </div>
    );
  }

  const sideways = picture.turns % 2 === 1;
  const name = textName(picture.file.name);

  function status() {
    if (reading.state === "unreadable") {
      return (
        <p role="alert" className="text-sm text-destructive">
          {t.unreadable}
        </p>
      );
    }
    if (model.state !== "ready") {
      return <ModelStatus lang={lang} model={model} size={reader.size} onRetry={reader.retry} onCancel={cancel} />;
    }
    if (reading.state === "failed") {
      return (
        <p role="alert" className="text-sm text-destructive">
          {t.failed}
        </p>
      );
    }
    if (reading.state === "done") {
      if (!reading.found) return <p className="text-sm text-muted-foreground">{t.empty}</p>;
      return (
        <>
          <label htmlFor={id} className="sr-only">
            {t.text}
          </label>
          <Textarea
            id={id}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="min-h-72 p-4 sm:min-h-96 md:text-base"
          />
          <div className="flex flex-wrap gap-2">
            <CopyButton lang={lang} value={text} />
            <Button
              variant="outline"
              disabled={!text}
              onClick={() => saveBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), name)}
            >
              <DownloadIcon />
              {t.download}
            </Button>
          </div>
        </>
      );
    }
    return (
      <JobProgress
        lang={lang}
        label={t.reading}
        value={reading.state === "reading" && reading.total > 0 ? reading.done / reading.total : null}
        onCancel={cancel}
      />
    );
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="outline" onClick={rotate} disabled={reading.state === "unreadable"}>
          <RotateCwIcon />
          {t.rotate}
        </Button>
        <FileDrop lang={lang} kind="image" compact onFiles={choose} />
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="grid h-72 place-items-center overflow-hidden rounded-xl bg-muted p-4 [container-type:size] sm:h-96">
          {picture.url ? (
            <img
              src={picture.url}
              alt={t.preview}
              style={{
                rotate: `${picture.turns * 90}deg`,
                maxWidth: sideways ? "100cqh" : "100cqw",
                maxHeight: sideways ? "100cqw" : "100cqh",
              }}
            />
          ) : (
            <ImageOffIcon className="size-8 text-muted-foreground" />
          )}
        </div>
        <div className="grid content-start gap-4">
          {status()}
          <p aria-live="polite" className="sr-only">
            {reading.state === "done" ? (reading.found ? t.ready : t.empty) : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
