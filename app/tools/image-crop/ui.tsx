import { createImageCropperController, type ImageCropperCropChangeDetails, type ImageCropperController } from "@ui-sdk/react/image-cropper";
import { cn } from "cn";
import { type CSSProperties, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import {
  FlipVerticalIcon,
  FlipHorizontalIcon,
  DownloadIcon,
  ImageOffIcon,
  RectangleHorizontalIcon,
  RectangleVerticalIcon,
  RotateCcwSquareIcon,
  RotateCwSquareIcon,
} from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Slider } from "~/components/ui/slider";
import { WorkingButton } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { type Crop, openImage, shownSize } from "~/lib/crop";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import { afterPaint } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import { Cropper } from "./cropper";
import {
  centerOf,
  cropOfSize,
  croppedName,
  cutImage,
  type FixedPreset,
  fittedSize,
  type Preset,
  presetCrop,
  presetLabel,
  presetRatio,
  presets,
  type SocialPreset,
  type SocialPresetId,
  socialPresets,
  sourceCrop,
  turns,
} from "./logic";

type Opened = { blob: Blob; source: Size; preview: Size };
type Picture = { id: string; file: File; opened?: Opened; unreadable?: boolean };
type Result = { width: number; height: number; size: number; file: File };

function dimensions(size: Size) {
  return `${size.width} × ${size.height} px`;
}

function fullCrop(preview: Size): Crop {
  return { x: 0, y: 0, width: preview.width, height: preview.height, rotation: 0, flipX: false, flipY: false };
}

export default function ImageCrop({ lang }: { lang: Lang }) {
  const t = useMessages().tools["image-crop"].ui;
  const locale = useNumberLocale(lang);
  const [picture, setPicture] = useState<Picture>();
  const latest = useRef<string | undefined>(undefined);

  async function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    const id = crypto.randomUUID();
    latest.current = id;
    setPicture({ id, file });
    try {
      const opened = await openImage(file);
      if (latest.current === id) setPicture({ id, file, opened });
    } catch {
      if (latest.current === id) setPicture({ id, file, unreadable: true });
    }
  }

  if (!picture) {
    return (
      <WorkspaceEmpty>
        <FileDrop lang={lang} kind="image" onFiles={choose} />
      </WorkspaceEmpty>
    );
  }

  if (picture.opened) return <Editor key={picture.id} lang={lang} file={picture.file} opened={picture.opened} onFiles={choose} />;

  return (
    <Workspace>
      <Canvas className="@2xl/main:col-span-2">
        <CanvasBar title={picture.file.name} meta={picture.unreadable ? undefined : formatBytes(picture.file.size, locale)}>
          <FileDrop lang={lang} kind="image" compact onFiles={choose} />
        </CanvasBar>
        {picture.unreadable ? (
          <CanvasProblem icon={<ImageOffIcon />}>{t.unreadable}</CanvasProblem>
        ) : (
          <div className="min-h-[min(60dvh,32rem)] flex-1 animate-pulse rounded-md bg-muted" />
        )}
      </Canvas>
    </Workspace>
  );
}

function Editor({ lang, file, opened, onFiles }: { lang: Lang; file: File; opened: Opened; onFiles: (files: File[]) => void }) {
  const texts = useMessages().tools["image-crop"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const { source, preview } = opened;
  const upright = preview.height > preview.width;
  const url = useObjectUrl(opened.blob);
  const [controller] = useState(createImageCropperController);
  const [preset, setPreset] = useState<Preset>("free");
  const [socialId, setSocialId] = useState<SocialPresetId | null>(null);
  const [portrait, setPortrait] = useState(upright);
  const [crop, setCrop] = useState<Crop>();
  const [angle, setAngle] = useState(0);
  const [result, setResult] = useState<Result>();
  const [failed, setFailed] = useState(false);
  const [working, setWorking] = useState(false);
  const frame = shownSize(preview, crop?.rotation ?? 0);
  const ratio = presetRatio(preset, portrait, frame);
  const area = crop ? sourceCrop(crop, preview, source, ratio) : undefined;
  const edited = preset !== "free" || angle !== 0 || (crop !== undefined && !sameCrop(crop, fullCrop(preview)));

  function change(next: Crop) {
    setCrop(next);
    setResult(undefined);
    setFailed(false);
  }

  function changeCrop(next: Crop, details: ImageCropperCropChangeDetails) {
    if (details.reason === "image-load") {
      const bounds = shownSize(preview, next.rotation);
      change({ ...next, ...(ratio ? presetCrop(bounds, ratio) : { x: 0, y: 0, width: bounds.width, height: bounds.height }) });
      return;
    }
    if (crop && next.rotation !== crop.rotation && turns(preset)) setPortrait((current) => !current);
    change(next);
  }

  function refit(nextPreset: Preset, nextPortrait: boolean, nextSocial: SocialPresetId | null = null) {
    setPreset(nextPreset);
    setSocialId(nextSocial);
    setPortrait(nextPortrait);
    const nextRatio = presetRatio(nextPreset, nextPortrait, frame);
    if (crop && nextRatio) change({ ...crop, ...presetCrop(frame, nextRatio, centerOf(crop)) });
  }

  function pickSocial(choice: SocialPreset) {
    refit(choice.preset, choice.portrait, choice.id);
  }

  function resize(wanted: Partial<Size>) {
    if (!crop || !area) return;
    const bounds = shownSize(source, crop.rotation);
    change(cropOfSize(crop, fittedSize(wanted, area, bounds, ratio), preview, source));
  }

  function flip(direction: "horizontal" | "vertical") {
    if (controller.flip(direction)) setAngle((current) => -current);
  }

  function reset() {
    setPreset("free");
    setSocialId(null);
    setPortrait(upright);
    setAngle(0);
    change(fullCrop(preview));
  }

  async function cut() {
    if (!crop) return;
    setFailed(false);
    setWorking(true);
    try {
      await afterPaint();
      const cropped = await cutImage(file, crop, preview, angle, ratio);
      const named = new File([cropped.blob], croppedName(file.name, cropped.format, texts), { type: cropped.blob.type });
      saveBlob(named, named.name);
      setResult({ width: cropped.width, height: cropped.height, size: cropped.blob.size, file: named });
    } catch {
      setFailed(true);
    } finally {
      setWorking(false);
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={`${dimensions(source)} · ${formatBytes(file.size, locale)}`}>
          <Button variant="ghost" size="sm" disabled={!edited} onClick={reset}>
            {t.reset}
          </Button>
          <FileDrop lang={lang} kind="image" compact onFiles={onFiles} />
        </CanvasBar>
        {url && (
          <Cropper url={url} name={file.name} preview={preview} crop={crop} ratio={ratio} angle={angle} controller={controller} onCropChange={changeCrop} />
        )}
      </Canvas>
      <Panel aria-label={texts.name}>
        <RatioPicker preset={preset} portrait={portrait} frame={frame} onChange={refit} />
        <SocialPicker active={socialId} onPick={pickSocial} />
        {area && <SizeFields size={area} onResize={resize} />}
        <TurnControls controller={controller} onFlip={flip} />
        <PanelGroup label={t.straighten} value={`${formatNumber(angle, locale, 1)}°`}>
          <div className="relative flex h-8 items-center">
            <span aria-hidden className="absolute top-1/2 left-1/2 h-3 w-px -translate-1/2 bg-foreground/25" />
            <Slider
              data-straighten=""
              aria-label={t.straighten}
              min={-45}
              max={45}
              step={0.5}
              value={[angle]}
              onValueChange={(value) => {
                setAngle(Array.isArray(value) ? value[0] : value);
                setResult(undefined);
              }}
              className="flex h-8 items-center [&_[data-slot=slider-indicator]]:hidden"
            />
          </div>
        </PanelGroup>
        <PanelResult>
          <p aria-live="polite" className={cn("min-h-5 text-sm text-pretty tabular-nums", failed ? "text-destructive" : "text-muted-foreground")}>
            {failed ? t.failed : result ? t.done(dimensions(result), formatBytes(result.size, locale)) : null}
          </p>
          {working ? (
            <WorkingButton className="w-full" label={t.cropping} />
          ) : (
            <MainButton size="lg" className="w-full" disabled={!area} onClick={cut}>
              <DownloadIcon />
              {t.crop}
            </MainButton>
          )}
          {result && <ContinueWith className="w-full justify-center" files={() => [result.file]} />}
        </PanelResult>
      </Panel>
    </Workspace>
  );
}

function sameCrop(a: Crop, b: Crop) {
  return (
    a.rotation === b.rotation &&
    a.flipX === b.flipX &&
    a.flipY === b.flipY &&
    Math.round(a.x) === b.x &&
    Math.round(a.y) === b.y &&
    Math.round(a.width) === b.width &&
    Math.round(a.height) === b.height
  );
}

function RatioPicker({
  preset,
  portrait,
  frame,
  onChange,
}: {
  preset: Preset;
  portrait: boolean;
  frame: Size;
  onChange: (preset: Preset, portrait: boolean) => void;
}) {
  const t = useMessages().tools["image-crop"].ui;
  const id = useId();
  const canTurn = turns(preset);

  function label(value: Preset) {
    if (value === "free") return t.free;
    if (value === "original") return t.original;
    return presetLabel(value as FixedPreset, portrait);
  }

  return (
    <PanelGroup
      label={t.ratio}
      labelId={`${id}-ratio`}
      value={
        <span className="-my-0.5 flex gap-0.5">
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t.portrait}
            title={t.portrait}
            aria-pressed={portrait}
            disabled={!canTurn}
            onClick={() => onChange(preset, true)}
            className="aria-pressed:bg-accent aria-pressed:text-foreground"
          >
            <RectangleVerticalIcon />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={t.landscape}
            title={t.landscape}
            aria-pressed={!portrait}
            disabled={!canTurn}
            onClick={() => onChange(preset, false)}
            className="aria-pressed:bg-accent aria-pressed:text-foreground"
          >
            <RectangleHorizontalIcon />
          </Button>
        </span>
      }
    >
      <div role="radiogroup" aria-labelledby={`${id}-ratio`} className="grid grid-cols-4 gap-1.5">
        {presets.map((value) => {
          const shape = presetRatio(value, portrait, frame);
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={value === preset}
              onClick={() => onChange(value, portrait)}
              className="grid h-14 content-center justify-items-center gap-1.5 rounded-lg border border-transparent bg-muted/60 text-xs text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-checked:border-foreground/80 aria-checked:bg-background aria-checked:font-medium aria-checked:text-foreground"
            >
              <span aria-hidden className="grid size-5 place-items-center">
                <span
                  className={cn("block max-h-full max-w-full rounded-[2px] border-[1.5px] border-current", shape ? "aspect-(--shape)" : "size-4 border-dashed")}
                  style={shape ? ({ "--shape": shape, [shape >= 1 ? "width" : "height"]: "100%" } as CSSProperties) : undefined}
                />
              </span>
              <span className="tabular-nums">{label(value)}</span>
            </button>
          );
        })}
      </div>
    </PanelGroup>
  );
}

function SocialPicker({ active, onPick }: { active: SocialPresetId | null; onPick: (choice: SocialPreset) => void }) {
  const t = useMessages().tools["image-crop"].ui;
  return (
    <PanelGroup label={t.social}>
      <div className="grid grid-cols-2 gap-1.5">
        {socialPresets.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={active === item.id}
            onClick={() => onPick(item)}
            className="flex items-center justify-between gap-1.5 rounded-lg border border-transparent bg-muted/60 px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-pressed:border-foreground/80 aria-pressed:bg-background aria-pressed:font-medium aria-pressed:text-foreground"
          >
            <span className="truncate">{t.socialNames[item.id]}</span>
            <span className="shrink-0 font-mono text-[11px] opacity-70 tabular-nums">{item.ratioLabel}</span>
          </button>
        ))}
      </div>
    </PanelGroup>
  );
}

function SizeFields({ size, onResize }: { size: Size; onResize: (wanted: Partial<Size>) => void }) {
  const t = useMessages().tools["image-crop"].ui;
  return (
    <PanelGroup label={t.size}>
      <div className="flex items-center gap-2">
        <SizeField label={t.width} value={size.width} onCommit={(width) => onResize({ width })} />
        <span aria-hidden className="text-muted-foreground">
          ×
        </span>
        <SizeField label={t.height} value={size.height} onCommit={(height) => onResize({ height })} />
        <span className="text-sm text-muted-foreground">px</span>
      </div>
    </PanelGroup>
  );
}

function SizeField({ label, value, onCommit }: { label: string; value: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    if (draft === null) return;
    const parsed = Number(draft.replace(/[^\d]/g, ""));
    setDraft(null);
    if (parsed > 0) onCommit(parsed);
  }

  return (
    <NumberField
      label={label}
      title={label}
      inputMode="numeric"
      value={draft ?? String(value)}
      onChange={setDraft}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit();
        if (event.key === "Escape") setDraft(null);
      }}
      className="h-9 w-[5.75rem] md:text-sm"
    />
  );
}

function TurnControls({ controller, onFlip }: { controller: ImageCropperController; onFlip: (direction: "horizontal" | "vertical") => void }) {
  const t = useMessages().tools["image-crop"].ui;
  const actions = [
    { label: t.rotateLeft, icon: RotateCcwSquareIcon, run: () => controller.rotate(-1) },
    { label: t.rotateRight, icon: RotateCwSquareIcon, run: () => controller.rotate(1) },
    { label: t.flipHorizontal, icon: FlipHorizontalIcon, run: () => onFlip("horizontal") },
    { label: t.flipVertical, icon: FlipVerticalIcon, run: () => onFlip("vertical") },
  ];
  return (
    <PanelGroup label={t.turn}>
      <div className="grid grid-cols-4 gap-1.5">
        {actions.map(({ label, icon: Icon, run }) => (
          <Button key={label} variant="outline" aria-label={label} title={label} onClick={run} className="h-9">
            <Icon />
          </Button>
        ))}
      </div>
    </PanelGroup>
  );
}
