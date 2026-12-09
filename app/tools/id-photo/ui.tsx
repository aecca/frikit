import { cn } from "cn";
import { type CSSProperties, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { DownloadIcon, ImageIcon, ImageOffIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { MemoryWarning } from "~/components/memory-warning";
import { ModelWorking } from "~/components/model-working";
import { NumberField } from "~/components/number-field";
import { PhotoCropper } from "~/components/photo-cropper";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Working, WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { downloadSize, openRemover } from "~/lib/background/remover";
import { type Crop, openImage } from "~/lib/crop";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Box, Size } from "~/lib/geometry";
import { estimateModelRamMb } from "~/lib/memory";
import { useModel } from "~/lib/model";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import { afterPaint } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { stageCover } from "~/lib/stage";
import {
  a4Grid,
  type Backdrop,
  backdropFill,
  backdrops,
  convertLength,
  customSize,
  guideArea,
  isBlurry,
  type LengthUnit,
  millimetersPer,
  type Output,
  outputName,
  outputs,
  photoPixels,
  photoSheetGrid,
  type PresetId,
  presetIds,
  presets,
  presetSize,
  readLength,
  sideLimits,
  sourceRegion,
} from "./logic";
import { makeFile, shownCutout, warmUp } from "./render";

type Picture = { id: string; file: File; blob?: Blob; source?: Size; preview?: Size; unreadable?: boolean };
type Choice = PresetId | "custom";
type Custom = { width: string; height: string; unit: LengthUnit };
type Sizing = { choice: Choice; custom: Custom; last: Size };
type Options = { backdrop: Backdrop; output: Output };
type Status = { file: File } | "working" | "failed";
type Cutout = { full: Blob; shown: Blob; size: Size };
type Cut = { pictureId: string; cutout?: Cutout };
type Counts = Record<Output, number>;
type Photo = ReturnType<typeof usePhoto>;
type Plan = ReturnType<typeof planPrint>;

const units: LengthUnit[] = ["cm", "mm"];

function sizeOf({ choice, custom }: Sizing, locale: string) {
  return choice === "custom" ? customSize(custom.width, custom.height, custom.unit, locale) : presetSize(choice);
}

function startSizing(lang: Lang): Sizing {
  return { choice: lang === "en" ? "2x2in" : "30x40", custom: { width: "", height: "", unit: "cm" }, last: presetSize("30x40") };
}

function photoCounts(size: Size | null): Counts | null {
  return size && { sheet: photoSheetGrid(size).count, a4: a4Grid(size).count, single: 1 };
}

function pictureMeta(picture: Picture, locale: string) {
  const bytes = formatBytes(picture.file.size, locale);
  if (!picture.source) return bytes;
  return `${formatNumber(picture.source.width, locale)} × ${formatNumber(picture.source.height, locale)} px · ${bytes}`;
}

function planPrint(photo: Photo, sizing: Sizing, options: Options, locale: string) {
  const { picture, crop } = photo;
  const size = sizeOf(sizing, locale);
  const frame = size ?? sizing.last;
  const ratio = frame.width / frame.height;
  const guide = sizing.choice === "custom" ? undefined : presets[sizing.choice].guide;
  const fill = backdropFill(options.backdrop);
  const cutout = fill ? photo.done?.cutout : undefined;
  const source = fill ? cutout?.full : picture?.file;
  const sourceSize = fill ? cutout?.size : picture?.source;
  const region = crop && picture?.preview && sourceSize ? sourceRegion(crop, picture.preview, sourceSize, ratio) : undefined;
  const counts = photoCounts(size);
  return {
    size,
    ratio,
    fill,
    counts,
    source,
    oval: guide && guideArea(guide, frame),
    url: (cutout && photo.cutoutUrl) || photo.originalUrl || undefined,
    blurry: region !== undefined && size !== null && isBlurry(region, size),
    ready: Boolean(picture?.preview && crop && source && counts && counts[options.output] > 0),
  };
}

function useRemoverBytes(wanted: boolean) {
  const [bytes, setBytes] = useState<number>();
  useEffect(() => {
    if (!wanted || bytes !== undefined) return;
    let active = true;
    downloadSize().then(
      (value) => {
        if (active) setBytes(value);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [wanted, bytes]);
  return bytes;
}

function usePhoto() {
  const [picture, setPicture] = useState<Picture>();
  const [crop, setCrop] = useState<Crop>();
  const [cut, setCut] = useState<Cut>();
  const latest = useRef<string | undefined>(undefined);
  const done = cut?.pictureId === picture?.id ? cut : undefined;
  const originalUrl = useObjectUrl(picture?.blob ?? null);
  const cutoutUrl = useObjectUrl(done?.cutout?.shown ?? null);

  async function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    const pictureId = crypto.randomUUID();
    latest.current = pictureId;
    setPicture({ id: pictureId, file });
    setCrop(undefined);
    setCut(undefined);
    warmUp();
    try {
      const opened = await openImage(file);
      if (latest.current !== pictureId) return;
      setPicture({ id: pictureId, file, blob: opened.blob, source: opened.source, preview: opened.preview });
    } catch {
      if (latest.current === pictureId) setPicture({ id: pictureId, file, unreadable: true });
    }
  }

  function retryCut() {
    if (done && !done.cutout) setCut(undefined);
  }

  return {
    picture,
    crop,
    setCrop,
    done,
    originalUrl,
    cutoutUrl,
    choose,
    retryCut,
    keepCut: (pictureId: string, cutout?: Cutout) => setCut({ pictureId, cutout }),
    isLatest: (pictureId: string) => latest.current === pictureId,
  };
}

export default function IdPhoto({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["id-photo"];
  const locale = useNumberLocale(lang);
  const photo = usePhoto();
  const [sizing, setSizing] = useState<Sizing>(() => startSizing(lang));
  const [options, setOptions] = useState<Options>({ backdrop: "original", output: "sheet" });
  const [status, setStatus] = useState<Status>();
  const plan = planPrint(photo, sizing, options, locale);
  const { picture } = photo;
  const cutting = Boolean(plan.fill && picture?.preview && !photo.done);
  const removerBytes = useRemoverBytes(cutting);

  function choose(files: File[]) {
    setStatus(undefined);
    void photo.choose(files);
  }

  function changeOptions(patch: Partial<Options>) {
    setOptions((current) => ({ ...current, ...patch }));
    setStatus(undefined);
  }

  function chooseBackdrop(backdrop: Backdrop) {
    photo.retryCut();
    changeOptions({ backdrop });
  }

  async function download() {
    const preview = photo.picture?.preview;
    if (!photo.picture || !preview || !photo.crop || !plan.size || !plan.source) return;
    const pictureId = photo.picture.id;
    setStatus("working");
    try {
      await afterPaint();
      const blob = await makeFile(options.output, plan.source, photo.crop, preview, plan.size, plan.fill ?? undefined);
      const file = new File([blob], outputName(options.output, plan.size, texts.fileWords), { type: blob.type });
      saveBlob(file, file.name);
      if (photo.isLatest(pictureId)) setStatus({ file });
    } catch {
      if (photo.isLatest(pictureId)) setStatus("failed");
    }
  }

  if (!picture) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" onFiles={choose} />
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={picture.file.name}>
        <CanvasBar title={picture.file.name} meta={pictureMeta(picture, locale)}>
          <FileDrop lang={lang} kind="image" compact onFiles={choose} />
        </CanvasBar>
        {cutting && <MemoryWarning neededMb={estimateModelRamMb(removerBytes)} />}
        {picture.unreadable ? (
          <CanvasProblem icon={<ImageOffIcon />}>{texts.ui.unreadable}</CanvasProblem>
        ) : (
          <PhotoStage
            lang={lang}
            picture={picture}
            photo={photo}
            plan={plan}
            onCrop={(next) => {
              photo.setCrop(next);
              setStatus(undefined);
            }}
            onCancelBackdrop={() => chooseBackdrop("original")}
          />
        )}
      </Canvas>
      <Panel aria-label={texts.name}>
        <SizeGroup
          sizing={sizing}
          locale={locale}
          onChange={(next) => {
            setSizing(next);
            setStatus(undefined);
          }}
        />
        <BackdropGroup value={options.backdrop} onChange={chooseBackdrop} />
        <FormatGroup output={options.output} size={plan.size} counts={plan.counts} locale={locale} onChange={(output) => changeOptions({ output })} />
        <PhotoResult
          status={status}
          cutting={cutting}
          blurry={plan.blurry}
          output={options.output}
          ready={plan.ready && status !== "working"}
          locale={locale}
          onDownload={download}
        />
      </Panel>
    </Workspace>
  );
}

function PhotoStage({
  lang,
  picture,
  photo,
  plan,
  onCrop,
  onCancelBackdrop,
}: {
  lang: Lang;
  picture: Picture;
  photo: Photo;
  plan: Plan;
  onCrop: (crop: Crop) => void;
  onCancelBackdrop: () => void;
}) {
  const t = useMessages().tools["id-photo"].ui;
  return (
    <>
      <div
        className={cn(
          "contents [&_img]:bg-(color:--backdrop)",
          plan.oval && "[--stage-h:calc(100dvh-15.25rem)] md:[--stage-h:calc(100dvh-11.75rem)]",
        )}
        style={{ "--backdrop": plan.fill ?? "transparent" } as CSSProperties}
      >
        <PhotoCropper
          picture={{ id: picture.id, name: picture.file.name, url: plan.url, preview: picture.preview }}
          label={t.cropper}
          selectionLabel={t.selection}
          ratio={plan.ratio}
          crop={photo.crop}
          onCropChange={onCrop}
          overlay={plan.oval && <Oval area={plan.oval} />}
          cover={<BackdropProgress lang={lang} picture={picture} photo={photo} fill={plan.fill} onCancel={onCancelBackdrop} />}
        />
      </div>
      {plan.oval && <p className="text-sm text-pretty text-muted-foreground">{t.guide}</p>}
    </>
  );
}

function Oval({ area }: { area: Box }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute rounded-[50%] border border-white/90 shadow-[0_0_0_1px_rgb(0_0_0/0.25)]"
      style={{ left: `${area.x * 100}%`, top: `${area.y * 100}%`, width: `${area.width * 100}%`, height: `${area.height * 100}%` }}
    />
  );
}

function BackdropProgress({
  lang,
  picture,
  photo,
  fill,
  onCancel,
}: {
  lang: Lang;
  picture: Picture;
  photo: Photo;
  fill: string | null;
  onCancel: () => void;
}) {
  const t = useMessages().tools["id-photo"].ui;
  const { done } = photo;
  if (!fill || !picture.preview || done?.cutout) return null;
  if (done) {
    return (
      <p
        role="alert"
        className="absolute inset-x-3 top-3 z-10 rounded-lg bg-background/90 px-3 py-2 text-sm text-pretty text-destructive shadow-sm backdrop-blur-sm"
      >
        {t.backgroundFailed}
      </p>
    );
  }
  return (
    <Cutter
      key={picture.id}
      lang={lang}
      file={picture.file}
      preview={picture.preview}
      onCut={(cutout) => photo.keepCut(picture.id, cutout)}
      onCancel={onCancel}
    />
  );
}

function Cutter({
  lang,
  file,
  preview,
  onCut,
  onCancel,
}: {
  lang: Lang;
  file: File;
  preview: Size;
  onCut: (cutout?: Cutout) => void;
  onCancel: () => void;
}) {
  const t = useMessages().tools["id-photo"].ui;
  const remover = useModel({ open: openRemover, size: downloadSize, needed: true });
  const ready = remover.model.state === "ready";

  const run = useEffectEvent(async () => {
    const engine = remover.engine.current;
    if (!engine) return;
    const result = await engine.cut(file);
    if (remover.engine.current !== engine) return;
    if (!("cutout" in result)) {
      onCut();
      return;
    }
    const { blob, width, height } = result.cutout;
    try {
      const shown = await shownCutout(blob, preview);
      if (remover.engine.current === engine) onCut({ full: blob, shown, size: { width, height } });
    } catch {
      if (remover.engine.current === engine) onCut();
    }
  });

  useEffect(() => {
    if (ready) void run();
  }, [ready]);

  if (!ready) return <ModelWorking lang={lang} model={remover.model} className={stageCover} onCancel={onCancel} onRetry={remover.retry} />;
  return <Working className={stageCover} title={t.cutting} onCancel={onCancel} />;
}

function SizeGroup({ sizing, locale, onChange }: { sizing: Sizing; locale: string; onChange: (next: Sizing) => void }) {
  const t = useMessages().tools["id-photo"].ui;
  const id = useId();
  const number = (value: number) => formatNumber(value, locale);

  function sizeText(preset: PresetId) {
    const { width, height, unit } = presets[preset];
    return `${number(width)} × ${number(height)} ${unit === "in" ? t.inches : "cm"}`;
  }

  function choiceLabel(value: Choice) {
    if (value === "custom") return <span>{t.custom}</span>;
    return (
      <>
        <span>{sizeText(value)}</span>
        <span className="min-w-0 truncate text-muted-foreground">{t.purposes[value]}</span>
      </>
    );
  }

  const items = [
    ...presetIds.map((value) => ({ value, label: `${sizeText(value)}, ${t.purposes[value]}` })),
    { value: "custom" as const, label: t.custom },
  ];

  function choose(next: Choice) {
    const { custom } = sizing;
    if (next === "custom" && !custom.width.trim() && !custom.height.trim()) {
      const frame = sizeOf(sizing, locale) ?? sizing.last;
      const factor = millimetersPer[custom.unit];
      onChange({ choice: next, custom: { ...custom, width: number(frame.width / factor), height: number(frame.height / factor) }, last: frame });
      return;
    }
    onChange({ ...sizing, choice: next });
  }

  return (
    <PanelGroup label={t.size} labelId={id}>
      <Select items={items} value={sizing.choice} onValueChange={(value: Choice | null) => value && choose(value)}>
        <SelectTrigger aria-labelledby={id} className="w-full">
          <SelectValue className="min-w-0">{choiceLabel(sizing.choice)}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value} label={item.label}>
              {() => choiceLabel(item.value)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {sizing.choice === "custom" && <CustomSize sizing={sizing} locale={locale} onChange={onChange} />}
    </PanelGroup>
  );
}

function CustomSize({ sizing, locale, onChange }: { sizing: Sizing; locale: string; onChange: (next: Sizing) => void }) {
  const t = useMessages().tools["id-photo"].ui;
  const id = useId();
  const { custom } = sizing;
  const number = (value: number) => formatNumber(value, locale);
  const factor = millimetersPer[custom.unit];
  const valid = customSize(custom.width, custom.height, custom.unit, locale) !== null;

  function change(next: Custom) {
    onChange({ ...sizing, custom: next, last: customSize(next.width, next.height, next.unit, locale) ?? sizing.last });
  }

  function changeUnit(unit: LengthUnit) {
    const convert = (text: string) => {
      const value = convertLength(text, custom.unit, unit, locale);
      return value === null ? text : number(value);
    };
    change({ width: convert(custom.width), height: convert(custom.height), unit });
  }

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-width`} className="font-normal text-muted-foreground">
            {t.width}
          </Label>
          <NumberField
            id={`${id}-width`}
            value={custom.width}
            aria-invalid={readLength(custom.width, custom.unit, locale) === null || undefined}
            onChange={(width) => change({ ...custom, width })}
            className="w-full"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-height`} className="font-normal text-muted-foreground">
            {t.height}
          </Label>
          <NumberField
            id={`${id}-height`}
            value={custom.height}
            aria-invalid={readLength(custom.height, custom.unit, locale) === null || undefined}
            onChange={(height) => change({ ...custom, height })}
            className="w-full"
          />
        </div>
        <SegmentedControl
          aria-label={t.unit}
          value={custom.unit}
          onValueChange={changeUnit}
          options={units.map((value) => ({ value, label: value }))}
        />
      </div>
      <p aria-live="polite" className="text-sm text-pretty text-destructive tabular-nums">
        {valid ? null : t.badSize(number(sideLimits.min / factor), number(sideLimits.max / factor), custom.unit)}
      </p>
    </>
  );
}

function BackdropGroup({ value, onChange }: { value: Backdrop; onChange: (value: Backdrop) => void }) {
  const t = useMessages().tools["id-photo"].ui;
  const id = useId();
  return (
    <PanelGroup label={t.background} labelId={id} value={t.backgrounds[value]}>
      <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-2.5">
        {backdrops.map((option) => {
          const fill = backdropFill(option);
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={option === value}
              aria-label={t.backgrounds[option]}
              title={t.backgrounds[option]}
              onClick={() => onChange(option)}
              className="grid size-9 place-items-center rounded-full border border-foreground/15 bg-muted/60 text-muted-foreground transition-shadow focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring aria-checked:ring-2 aria-checked:ring-foreground aria-checked:ring-offset-2 aria-checked:ring-offset-background"
              style={fill ? { backgroundColor: fill } : undefined}
            >
              {!fill && <ImageIcon aria-hidden className="size-4" />}
            </button>
          );
        })}
      </div>
    </PanelGroup>
  );
}

function FormatGroup({
  output,
  size,
  counts,
  locale,
  onChange,
}: {
  output: Output;
  size: Size | null;
  counts: Counts | null;
  locale: string;
  onChange: (output: Output) => void;
}) {
  const t = useMessages().tools["id-photo"].ui;
  const id = useId();

  function meta(value: Output) {
    if (!size || !counts) return null;
    if (value === "single") {
      const { width, height } = photoPixels(size);
      return `${formatNumber(width, locale)} × ${formatNumber(height, locale)} px · JPG`;
    }
    const count = counts[value];
    if (count === 0) return t.noRoom;
    return `${t.copies(count, formatNumber(count, locale))} · ${value === "sheet" ? "JPG" : "PDF"}`;
  }

  return (
    <PanelGroup label={t.format} labelId={id}>
      <div role="radiogroup" aria-labelledby={id} className="grid gap-1.5">
        {outputs.map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={value === output}
            onClick={() => onChange(value)}
            className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-transparent bg-muted/60 px-3 py-2 text-left text-sm text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-checked:border-foreground/80 aria-checked:bg-background aria-checked:text-foreground"
          >
            <span className="font-medium">{t.outputs[value]}</span>
            <span className="min-w-0 truncate text-[13px] text-muted-foreground tabular-nums">{meta(value)}</span>
          </button>
        ))}
      </div>
    </PanelGroup>
  );
}

function PhotoResult({
  status,
  cutting,
  blurry,
  output,
  ready,
  locale,
  onDownload,
}: {
  status?: Status;
  cutting: boolean;
  blurry: boolean;
  output: Output;
  ready: boolean;
  locale: string;
  onDownload: () => void;
}) {
  const t = useMessages().tools["id-photo"].ui;
  const image = typeof status === "object" && status.file.type.startsWith("image/") ? status.file : undefined;
  return (
    <PanelResult>
      <div aria-live="polite" className="grid gap-1 text-sm text-pretty tabular-nums">
        <Outcome status={status} blurry={blurry} output={output} locale={locale} />
      </div>
      {status === "working" ? (
        <WorkingButton className="w-full" label={t.making} />
      ) : cutting ? (
        <WorkingButton className="w-full" label={t.cutting} />
      ) : (
        <MainButton size="lg" className="w-full" disabled={!ready} onClick={onDownload}>
          <DownloadIcon />
          {t.download}
        </MainButton>
      )}
      {image && <ContinueWith className="w-full justify-center" files={() => [image]} />}
    </PanelResult>
  );
}

function Outcome({ status, blurry, output, locale }: { status?: Status; blurry: boolean; output: Output; locale: string }) {
  const t = useMessages().tools["id-photo"].ui;
  const percent = useMemo(() => new Intl.NumberFormat(locale, { style: "percent" }).format(1), [locale]);
  if (status === "failed") return <p className="text-destructive">{t.failed}</p>;
  const note = output === "sheet" ? t.printSheet : output === "a4" ? t.printA4(percent) : null;
  return (
    <>
      {typeof status === "object" ? <p className="font-medium">{t.done(status.file.name, formatBytes(status.file.size, locale))}</p> : blurry && <p>{t.blurry}</p>}
      {note && <p className="text-muted-foreground">{note}</p>}
    </>
  );
}
