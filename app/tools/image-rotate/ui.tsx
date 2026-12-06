import {
  CaretsToAxisDashedHorizontalIcon,
  CaretsToAxisDashedVerticalIcon,
  DownloadIcon,
  ImageIcon,
  ImageOffIcon,
  type LucideIcon,
  RotateCcwIcon,
  RotateCwIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { previewOf, thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { decodeImage } from "~/lib/image";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  cssTransform,
  isUpright,
  type Orientation,
  orientationKey,
  orientedSize,
  outputFormat,
  outputName,
  rotateBitmap,
  type Size,
  type Step,
  turn,
  upright,
} from "./logic";

type Rotated = { blob: Blob; name: string };
type Output = { key: string; rotated?: Rotated };
type Item = {
  id: string;
  file: File;
  preview?: string;
  orientation: Orientation;
  source?: Size;
  unreadable?: boolean;
  output?: Output;
};
type Done = Item & { output: { key: string; rotated: Rotated } };

const rotations: Step[] = ["left", "right"];
const flips: Step[] = ["horizontal", "vertical"];
const steps = [...rotations, ...flips];

const icons: Record<Step, LucideIcon> = {
  left: RotateCcwIcon,
  right: RotateCwIcon,
  horizontal: CaretsToAxisDashedVerticalIcon,
  vertical: CaretsToAxisDashedHorizontalIcon,
};

const texts = {
  es: {
    rotate: "Girar",
    rotateAll: "Girar todas",
    flip: "Voltear",
    flipAll: "Voltear todas",
    buttons: { left: "Izquierda", right: "Derecha", horizontal: "Horizontal", vertical: "Vertical" },
    steps: {
      left: "Girar a la izquierda",
      right: "Girar a la derecha",
      horizontal: "Voltear en horizontal",
      vertical: "Voltear en vertical",
    },
    working: "Preparando…",
    unreadable: "Tu navegador no puede abrir esta imagen.",
    failed: "No se pudo girar esta imagen.",
    download: "Descargar",
    downloadAll: "Descargar todo",
    remove: "Quitar",
    hint: (count: number) =>
      count === 1 ? "Gira o voltea la imagen para descargarla." : "Gira o voltea alguna imagen para descargarla.",
    weight: (count: number, before: string, after: string) =>
      `${count === 1 ? "Peso" : "Peso total"}: ${before} → ${after}.`,
    zipName: "imagenes-giradas.zip",
  },
  pt: {
    rotate: "Girar",
    rotateAll: "Girar todas",
    flip: "Espelhar",
    flipAll: "Espelhar todas",
    buttons: { left: "Esquerda", right: "Direita", horizontal: "Horizontal", vertical: "Vertical" },
    steps: {
      left: "Girar para a esquerda",
      right: "Girar para a direita",
      horizontal: "Espelhar na horizontal",
      vertical: "Espelhar na vertical",
    },
    working: "Preparando…",
    unreadable: "Seu navegador não consegue abrir esta imagem.",
    failed: "Não foi possível girar esta imagem.",
    download: "Baixar",
    downloadAll: "Baixar tudo",
    remove: "Remover",
    hint: (count: number) =>
      count === 1 ? "Gire ou espelhe a imagem para baixá-la." : "Gire ou espelhe alguma imagem para baixá-la.",
    weight: (count: number, before: string, after: string) =>
      `${count === 1 ? "Peso" : "Peso total"}: ${before} → ${after}.`,
    zipName: "imagens-giradas.zip",
  },
  en: {
    rotate: "Rotate",
    rotateAll: "Rotate all",
    flip: "Flip",
    flipAll: "Flip all",
    buttons: { left: "Left", right: "Right", horizontal: "Horizontal", vertical: "Vertical" },
    steps: {
      left: "Rotate left",
      right: "Rotate right",
      horizontal: "Flip horizontally",
      vertical: "Flip vertically",
    },
    working: "Preparing…",
    unreadable: "Your browser cannot open this image.",
    failed: "This image could not be rotated.",
    download: "Download",
    downloadAll: "Download all",
    remove: "Remove",
    hint: (count: number) =>
      count === 1 ? "Rotate or flip the image to download it." : "Rotate or flip an image to download it.",
    weight: (count: number, before: string, after: string) =>
      `${count === 1 ? "File size" : "Total file size"}: ${before} → ${after}.`,
    zipName: "rotated-images.zip",
  },
};

function dimensions(size: Size) {
  return `${size.width} × ${size.height}`;
}

function StepGroup({
  id,
  label,
  steps,
  names,
  onStep,
}: {
  id: string;
  label: string;
  steps: Step[];
  names: Record<Step, string>;
  onStep: (step: Step) => void;
}) {
  return (
    <div role="group" aria-labelledby={id} className="grid gap-2">
      <span id={id} className="text-sm font-medium">
        {label}
      </span>
      <div className="flex flex-wrap gap-2">
        {steps.map((step) => {
          const Icon = icons[step];
          return (
            <Button key={step} variant="outline" onClick={() => onStep(step)}>
              <Icon />
              {names[step]}
            </Button>
          );
        })}
      </div>
    </div>
  );
}

function Preview({ item }: { item: Item }) {
  const transform = cssTransform(item.orientation);
  if (!item.preview) return <div className="h-72" />;
  if (!item.source) {
    return (
      <div className="grid h-72 place-items-center">
        <img src={item.preview} alt="" className="max-h-full max-w-full" style={{ transform: transform || undefined }} />
      </div>
    );
  }
  const shown = orientedSize(item.source, item.orientation);
  const sideways = item.orientation.angle % 180 !== 0;
  return (
    <div className="grid h-72 place-items-center">
      <div
        className="relative"
        style={{
          width: `min(100%, ${(18 * shown.width) / shown.height}rem, ${shown.width}px)`,
          aspectRatio: `${shown.width} / ${shown.height}`,
        }}
      >
        <img
          src={item.preview}
          alt=""
          className="absolute top-1/2 left-1/2 max-w-none"
          style={{
            width: sideways ? `${(100 * shown.height) / shown.width}%` : "100%",
            height: sideways ? `${(100 * shown.width) / shown.height}%` : "100%",
            transform: `translate(-50%, -50%) ${transform}`.trim(),
          }}
        />
      </div>
    </div>
  );
}

export default function ImageRotate({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const work = items.map((item) => `${item.id}:${orientationKey(item.orientation)}`).join(" ");
  const latest = useRef(items);
  const previews = usePreviews();

  useEffect(() => {
    latest.current = items;
  }, [items]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      for (const item of latest.current) {
        if (cancelled) return;
        const key = orientationKey(item.orientation);
        const changed = !isUpright(item.orientation);
        if (item.unreadable || (item.source && (!changed || item.output?.key === key))) continue;
        const bitmap = await decodeImage(item.file).catch(() => null);
        if (!bitmap) {
          update(item.id, { unreadable: true });
          continue;
        }
        const source = { width: bitmap.width, height: bitmap.height };
        const preview = item.preview ?? (await previewOf(bitmap).then(previews.track, () => undefined));
        if (!changed || cancelled) {
          bitmap.close();
          update(item.id, { source, preview });
          continue;
        }
        const result = await rotateBitmap(bitmap, item.orientation, outputFormat(item.file.type, item.file.name)).catch(
          () => null,
        );
        bitmap.close();
        update(item.id, {
          source,
          preview,
          output: { key, rotated: result ? { blob: result.blob, name: outputName(item.file.name, result.format) } : undefined },
        });
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [work]);

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, preview: previews.direct(file), orientation: upright }));
    setItems((current) => [...current, ...added]);
  }

  function remove(item: Item) {
    previews.release(item.preview);
    setItems((current) => current.filter((other) => other.id !== item.id));
  }

  function turnOne(itemId: string, step: Step) {
    setItems((current) =>
      current.map((item) => (item.id === itemId ? { ...item, orientation: turn(item.orientation, step) } : item)),
    );
  }

  function turnAll(step: Step) {
    setItems((current) => current.map((item) => ({ ...item, orientation: turn(item.orientation, step) })));
  }

  const single = items.length === 1;
  const readable = items.filter((item) => !item.unreadable);
  const changed = readable.some((item) => !isUpright(item.orientation));
  const done = items.filter(
    (item): item is Done =>
      !isUpright(item.orientation) &&
      item.output?.key === orientationKey(item.orientation) &&
      item.output.rotated !== undefined,
  );
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.output.rotated.blob.size, 0);
  const busy = readable.some(
    (item) =>
      !item.source || (!isUpright(item.orientation) && item.output?.key !== orientationKey(item.orientation)),
  );

  function icon(item: Item) {
    if (single) return item.unreadable ? <ImageOffIcon /> : <ImageIcon />;
    if (!item.preview || item.unreadable) return thumbnail(undefined, item.unreadable).icon;
    return (
      <img
        src={item.preview}
        alt=""
        className="size-11 shrink-0 rounded-md bg-muted object-cover"
        style={{ transform: cssTransform(item.orientation) || undefined }}
      />
    );
  }

  function meta(item: Item) {
    if (item.unreadable) return <span className="text-destructive">{t.unreadable}</span>;
    const bytes = formatBytes(item.file.size, locale);
    if (!item.source) return bytes;
    if (isUpright(item.orientation)) return `${dimensions(item.source)} · ${bytes}`;
    if (item.output?.key !== orientationKey(item.orientation)) return t.working;
    const rotated = item.output.rotated;
    if (!rotated) return <span className="text-destructive">{t.failed}</span>;
    return `${dimensions(orientedSize(item.source, item.orientation))} · ${bytes} → ${formatBytes(rotated.blob.size, locale)}`;
  }

  function downloadAll() {
    return saveFiles(done.map((item) => item.output.rotated), t.zipName);
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="image" multiple onFiles={add} />;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <StepGroup
          id={`${id}-rotate`}
          label={single ? t.rotate : t.rotateAll}
          steps={rotations}
          names={t.buttons}
          onStep={turnAll}
        />
        <StepGroup id={`${id}-flip`} label={single ? t.flip : t.flipAll} steps={flips} names={t.buttons} onStep={turnAll} />
        <div className="ml-auto">
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </div>
      </div>
      {single && !items[0].unreadable && (
        <div className="rounded-xl bg-muted p-4 sm:p-6">
          <Preview item={items[0]} />
        </div>
      )}
      <FileList>
        {items.map((item) => {
          const rotated =
            !isUpright(item.orientation) && item.output?.key === orientationKey(item.orientation)
              ? item.output.rotated
              : undefined;
          return (
            <FileRow
              key={item.id}
              icon={icon(item)}
              name={item.file.name}
              meta={meta(item)}
            >
              {!single &&
                !item.unreadable &&
                steps.map((step) => {
                  const Icon = icons[step];
                  return (
                    <Button
                      key={step}
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`${t.steps[step]}: ${item.file.name}`}
                      onClick={() => turnOne(item.id, step)}
                    >
                      <Icon />
                    </Button>
                  );
                })}
              {rotated && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t.download}: ${item.file.name}`}
                  onClick={() => saveBlob(rotated.blob, rotated.name)}
                >
                  <DownloadIcon />
                </Button>
              )}
              <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${item.file.name}`} onClick={() => remove(item)}>
                <XIcon />
              </Button>
            </FileRow>
          );
        })}
      </FileList>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={busy || done.length === 0} onClick={downloadAll}>
          <DownloadIcon />
          {done.length > 1 ? t.downloadAll : t.download}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
          {readable.length > 0 && !changed
            ? t.hint(readable.length)
            : !busy && done.length > 0
              ? t.weight(done.length, formatBytes(before, locale), formatBytes(after, locale))
              : null}
        </p>
      </div>
      {!busy && done.length > 0 && (
        <ContinueWith
          files={() =>
            done.map(({ output: { rotated } }) => new File([rotated.blob], rotated.name, { type: rotated.blob.type }))
          }
        />
      )}
    </div>
  );
}
