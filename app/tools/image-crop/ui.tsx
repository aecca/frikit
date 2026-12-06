import type { ImageCropperCropChangeDetails } from "@ui-sdk/react/image-cropper";
import { DownloadIcon } from "lucide-react";
import { useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PhotoCropper } from "~/components/photo-cropper";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { type Crop, openImage, shownSize } from "~/lib/crop";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import {
  centerOf,
  croppedName,
  cutImage,
  type Preset,
  presetCrop,
  presetRatio,
  presets,
  sourceCrop,
} from "./logic";

type Picture = { id: string; file: File; blob?: Blob; source?: Size; preview?: Size; unreadable?: boolean };
type Result = { width: number; height: number; size: number; file: File };

function dimensions(size: { width: number; height: number }) {
  return `${size.width} × ${size.height} px`;
}

export default function ImageCrop({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["image-crop"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [picture, setPicture] = useState<Picture>();
  const [preset, setPreset] = useState<Preset>("free");
  const [crop, setCrop] = useState<Crop>();
  const [result, setResult] = useState<Result>();
  const [failed, setFailed] = useState(false);
  const latest = useRef<string | undefined>(undefined);
  const ratio = presetRatio(preset);
  const url = useObjectUrl(picture?.blob ?? null);

  async function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    const pictureId = crypto.randomUUID();
    latest.current = pictureId;
    setPicture({ id: pictureId, file });
    setCrop(undefined);
    setResult(undefined);
    setFailed(false);
    try {
      const opened = await openImage(file);
      if (latest.current !== pictureId) return;
      setPicture({ id: pictureId, file, blob: opened.blob, source: opened.source, preview: opened.preview });
    } catch {
      if (latest.current === pictureId) setPicture({ id: pictureId, file, unreadable: true });
    }
  }

  function changeCrop(next: Crop, details: ImageCropperCropChangeDetails) {
    setResult(undefined);
    setFailed(false);
    if (details.reason === "image-load" && ratio && picture?.preview) {
      setCrop({ ...next, ...presetCrop(shownSize(picture.preview, next.rotation), ratio) });
      return;
    }
    setCrop(next);
  }

  function choosePreset(next: Preset) {
    setPreset(next);
    setResult(undefined);
    const nextRatio = presetRatio(next);
    if (nextRatio && crop && picture?.preview) {
      setCrop({ ...crop, ...presetCrop(shownSize(picture.preview, crop.rotation), nextRatio, centerOf(crop)) });
    }
  }

  const area =
    crop && picture?.preview && picture.source ? sourceCrop(crop, picture.preview, picture.source, ratio) : undefined;

  async function cut() {
    if (!picture?.preview || !crop) return;
    setFailed(false);
    try {
      const cropped = await cutImage(picture.file, crop, picture.preview, ratio);
      const file = new File([cropped.blob], croppedName(picture.file.name, cropped.format, texts), { type: cropped.blob.type });
      saveBlob(file, file.name);
      setResult({ width: cropped.width, height: cropped.height, size: cropped.blob.size, file });
    } catch {
      setFailed(true);
    }
  }

  if (!picture) return <FileDrop lang={lang} kind="image" onFiles={choose} />;

  if (picture.unreadable) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="alert" className="text-destructive">
          {t.unreadable}
        </p>
        <FileDrop lang={lang} kind="image" compact onFiles={choose} />
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid max-w-full gap-2">
          <div className="flex items-center justify-between gap-4 text-sm">
            <span id={`${id}-ratio`} className="font-medium">
              {t.ratio}
            </span>
            {area && <span className="text-muted-foreground tabular-nums">{dimensions(area)}</span>}
          </div>
          <SegmentedControl
            aria-labelledby={`${id}-ratio`}
            value={preset}
            onValueChange={choosePreset}
            options={presets.map((value) => ({ value, label: value === "free" ? t.free : value }))}
            className="flex-wrap"
          />
        </div>
        <div className="ml-auto">
          <FileDrop lang={lang} kind="image" compact onFiles={choose} />
        </div>
      </div>
      <PhotoCropper
        picture={{ id: picture.id, name: picture.file.name, url: url ?? undefined, preview: picture.preview }}
        label={t.cropper}
        selectionLabel={t.selection}
        ratio={ratio}
        crop={crop}
        onCropChange={changeCrop}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={!area} onClick={cut}>
          <DownloadIcon />
          {t.crop}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
          {failed ? (
            <span className="text-destructive">{t.failed}</span>
          ) : result ? (
            t.done(dimensions(result), formatBytes(result.size, locale))
          ) : null}
        </p>
      </div>
      {result && <ContinueWith files={() => [result.file]} />}
    </div>
  );
}
