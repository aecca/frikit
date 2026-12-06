import { cn } from "cn";
import {
  CaretsToAxisDashedHorizontalIcon,
  CaretsToAxisDashedVerticalIcon,
  DownloadIcon,
  ImageOffIcon,
  LoaderCircleIcon,
  type LucideIcon,
  RotateCcwSquareIcon,
  RotateCwSquareIcon,
  XIcon,
} from "lucide-react";
import { type CSSProperties, useEffect, useEffectEvent, useId, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { previewOf, usePreviews } from "~/lib/codecs/thumbnail";
import { saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { decodeImage } from "~/lib/image";
import { mapLimit } from "~/lib/limit";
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
  type Step,
  turn,
  upright,
} from "./logic";
import { type TurnedThumb, TurnedStrip } from "./turned-strip";

type Scope = "one" | "all";
type Rotated = { blob: Blob; name: string };
type Output = { key: string; rotated?: Rotated };
type Item = { id: string; file: File; preview?: string; orientation: Orientation; source?: Size; unreadable?: boolean; output?: Output };
type Done = Item & { output: { key: string; rotated: Rotated } };

const rotations: Step[] = ["left", "right"];
const flips: Step[] = ["horizontal", "vertical"];
const scopes: Scope[] = ["one", "all"];

const icons: Record<Step, LucideIcon> = {
  left: RotateCcwSquareIcon,
  right: RotateCwSquareIcon,
  horizontal: CaretsToAxisDashedVerticalIcon,
  vertical: CaretsToAxisDashedHorizontalIcon,
};

const checkers = "bg-[repeating-conic-gradient(oklch(0_0_0/6%)_0_25%,transparent_0_50%)] bg-size-[16px_16px]";

function dimensions(size: Size) {
  return `${size.width} × ${size.height}`;
}

function outputOf(item: Item) {
  return !isUpright(item.orientation) && item.output?.key === orientationKey(item.orientation) ? item.output : undefined;
}

function needsWork(item: Item) {
  return !item.unreadable && (!item.source || (!isUpright(item.orientation) && !outputOf(item)));
}

function turning(item: Item) {
  return !item.unreadable && !isUpright(item.orientation) && !outputOf(item);
}

async function patchFor(item: Item, signal: AbortSignal, track: (blob: Blob) => string): Promise<Partial<Item>> {
  const bitmap = await decodeImage(item.file).catch(() => null);
  if (!bitmap) return { unreadable: true };
  try {
    const source = { width: bitmap.width, height: bitmap.height };
    const preview = item.preview ?? (await previewOf(bitmap).then(track, () => undefined));
    if (isUpright(item.orientation) || signal.aborted) return { source, preview };
    const result = await rotateBitmap(bitmap, item.orientation, outputFormat(item.file.type, item.file.name)).catch(() => null);
    const rotated = result ? { blob: result.blob, name: outputName(item.file.name, result.format) } : undefined;
    return { source, preview, output: { key: orientationKey(item.orientation), rotated } };
  } finally {
    bitmap.close();
  }
}

function useRotating() {
  const [items, setItems] = useState<Item[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const previews = usePreviews();
  const work = items.map((item) => `${item.id}:${orientationKey(item.orientation)}`).join(" ");

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  const rotate = useEffectEvent((signal: AbortSignal) =>
    mapLimit(items, 1, async (item) => {
      if (signal.aborted || !needsWork(item)) return;
      update(item.id, await patchFor(item, signal, previews.track));
    }),
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => rotate(controller.signal), 150);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [work]);

  function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, preview: previews.direct(file), orientation: upright }));
    setItems((current) => [...current, ...added]);
    setSelectedId(added[0]?.id ?? null);
  }

  function remove(item: Item) {
    previews.release(item.preview);
    const index = items.findIndex((other) => other.id === item.id);
    const rest = items.filter((other) => other.id !== item.id);
    setItems(rest);
    setSelectedId(rest[Math.min(index, rest.length - 1)]?.id ?? null);
  }

  function turnPhotos(step: Step, onlyId: string | null) {
    setItems((current) =>
      current.map((item) => (onlyId === null || item.id === onlyId ? { ...item, orientation: turn(item.orientation, step) } : item)),
    );
  }

  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  return { items, selected, select: setSelectedId, add, remove, turn: turnPhotos };
}

export default function ImageRotate({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-rotate"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [scope, setScope] = useState<Scope>("one");
  const job = useRotating();
  const { items, selected } = job;
  const readable = items.filter((item) => !item.unreadable);
  const changed = readable.some((item) => !isUpright(item.orientation));
  const done = items.filter((item): item is Done => outputOf(item)?.rotated !== undefined);
  const busy = items.some(turning);
  const ready = !busy && done.length > 0;

  function downloadAll() {
    return saveFiles(
      done.map((item) => item.output.rotated),
      t.zipName,
    );
  }

  if (!selected) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" multiple onFiles={job.add} />
      </WorkspaceEmpty>
    );
  }

  const several = items.length > 1;
  const onStep = (step: Step) => job.turn(step, several && scope === "all" ? null : selected.id);

  return (
    <Workspace>
      <Canvas aria-label={selected.file.name}>
        <CanvasBar title={selected.file.name} meta={facts(selected, locale)}>
          {several && (
            <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${selected.file.name}`} onClick={() => job.remove(selected)}>
              <XIcon />
            </Button>
          )}
          <FileDrop lang={lang} kind="image" multiple compact onFiles={job.add} />
        </CanvasBar>
        <PhotoView key={selected.id} item={selected} />
        {several && <TurnedStrip items={items.map((item) => thumb(item, locale))} selectedId={selected.id} onSelect={job.select} />}
      </Canvas>
      <Panel aria-label={texts.name}>
        {several && <ScopeControl scope={scope} onChange={setScope} />}
        <StepGroup label={t.rotate} steps={rotations} onStep={onStep} />
        <StepGroup label={t.flip} steps={flips} onStep={onStep} />
        <PanelResult>
          <div aria-live="polite" className="grid min-h-11 content-center gap-0.5">
            <Summary readable={readable.length} changed={changed} busy={busy} done={done} locale={locale} />
          </div>
          <Button size="lg" className="w-full" disabled={!ready} onClick={downloadAll}>
            <DownloadIcon />
            {done.length > 1 ? t.downloadAll : t.download}
          </Button>
          {ready && (
            <ContinueWith
              className="w-full justify-center"
              files={() => done.map(({ output: { rotated } }) => new File([rotated.blob], rotated.name, { type: rotated.blob.type }))}
            />
          )}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function facts(item: Item, locale: string) {
  const size = formatBytes(item.file.size, locale);
  if (item.unreadable || !item.source) return size;
  const shown = dimensions(orientedSize(item.source, item.orientation));
  const rotated = outputOf(item)?.rotated;
  return rotated ? `${shown} · ${size} → ${formatBytes(rotated.blob.size, locale)}` : `${shown} · ${size}`;
}

function thumb(item: Item, locale: string): TurnedThumb {
  const base = { id: item.id, name: item.file.name, preview: item.preview, transform: cssTransform(item.orientation) || undefined };
  if (item.unreadable) return { ...base, failed: true, note: "—" };
  if (isUpright(item.orientation)) return base;
  const output = outputOf(item);
  if (!output) return { ...base, note: "…" };
  return output.rotated ? { ...base, note: formatBytes(output.rotated.blob.size, locale) } : { ...base, failed: true, note: "—" };
}

function ScopeControl({ scope, onChange }: { scope: Scope; onChange: (scope: Scope) => void }) {
  const t = useMessages().tools["image-rotate"].ui;
  const id = useId();
  return (
    <PanelGroup label={t.applyTo} labelId={id}>
      <SegmentedControl aria-labelledby={id} value={scope} onValueChange={onChange} options={scopes.map((value) => ({ value, label: t.scopes[value] }))} />
    </PanelGroup>
  );
}

function StepGroup({ label, steps, onStep }: { label: string; steps: Step[]; onStep: (step: Step) => void }) {
  const t = useMessages().tools["image-rotate"].ui;
  const id = useId();
  return (
    <PanelGroup label={label} labelId={id}>
      <div role="group" aria-labelledby={id} className="grid grid-cols-2 gap-1.5">
        {steps.map((step) => {
          const Icon = icons[step];
          return (
            <Button key={step} variant="outline" aria-label={t.steps[step]} onClick={() => onStep(step)}>
              <Icon />
              {t.buttons[step]}
            </Button>
          );
        })}
      </div>
    </PanelGroup>
  );
}

function PhotoView({ item }: { item: Item }) {
  const t = useMessages().tools["image-rotate"].ui;
  const output = outputOf(item);
  if (item.unreadable || (output && !output.rotated)) {
    return <CanvasProblem icon={<ImageOffIcon />}>{item.unreadable ? t.unreadable : t.failed}</CanvasProblem>;
  }
  if (!item.preview) {
    return (
      <div className="grid min-h-[min(55dvh,26rem)] flex-1 place-content-center justify-items-center gap-3 text-sm text-muted-foreground">
        <LoaderCircleIcon aria-hidden className="size-6 animate-spin" />
        <p>{t.working}</p>
      </div>
    );
  }
  return <TurnedPhoto preview={item.preview} orientation={item.orientation} source={item.source} />;
}

function TurnedPhoto({ preview, orientation, source }: { preview: string; orientation: Orientation; source?: Size }) {
  const [natural, setNatural] = useState<Size>();
  const base = source ?? natural;
  const shown = base ? orientedSize(base, orientation) : undefined;
  const ratio = shown ? shown.width / shown.height : 1;
  const sideways = orientation.angle % 180 !== 0;
  return (
    <div
      className="relative grid min-h-[min(55dvh,26rem)] flex-1 place-items-center [container-type:size] @max-2xl/main:aspect-(--ratio) @max-2xl/main:max-h-[65dvh] @max-2xl/main:min-h-0 @max-2xl/main:flex-none"
      style={{ "--ratio": ratio } as CSSProperties}
    >
      <div
        className={cn("relative overflow-hidden rounded-md shadow-[0_1px_3px_oklch(0_0_0/12%)]", checkers, !shown && "invisible")}
        style={{ width: `min(100cqw, 100cqh * ${ratio})`, aspectRatio: ratio }}
      >
        <img
          src={preview}
          alt=""
          draggable={false}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            if (naturalWidth && naturalHeight) setNatural({ width: naturalWidth, height: naturalHeight });
          }}
          className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
          style={{
            width: sideways ? `${100 / ratio}%` : "100%",
            height: sideways ? `${100 * ratio}%` : "100%",
            transform: `translate(-50%, -50%) ${cssTransform(orientation)}`.trim(),
          }}
        />
      </div>
    </div>
  );
}

function Summary({ readable, changed, busy, done, locale }: { readable: number; changed: boolean; busy: boolean; done: Done[]; locale: string }) {
  const t = useMessages().tools["image-rotate"].ui;
  if (readable === 0) return null;
  if (!changed) return <p className="text-sm text-pretty text-muted-foreground">{t.hint(readable)}</p>;
  if (busy) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />
        {t.working}
      </p>
    );
  }
  if (done.length === 0) return <p className="text-sm text-pretty text-destructive">{t.failed}</p>;
  const before = done.reduce((sum, item) => sum + item.file.size, 0);
  const after = done.reduce((sum, item) => sum + item.output.rotated.blob.size, 0);
  return (
    <>
      <p className="text-[15px] font-medium text-pretty">{t.ready(done.length)}</p>
      <p className="text-sm text-muted-foreground tabular-nums">{t.weight(done.length, formatBytes(before, locale), formatBytes(after, locale))}</p>
    </>
  );
}
