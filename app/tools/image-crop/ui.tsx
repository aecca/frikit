import type { ImageCropperCropChangeDetails } from "@ui-sdk/react/image-cropper";
import { DownloadIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { PhotoCropper } from "~/components/photo-cropper";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { type Crop, openImage, shownSize } from "~/lib/crop";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { useNumberLocale } from "~/lib/numbers";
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

type Picture = { id: string; file: File; url?: string; source?: Size; preview?: Size; unreadable?: boolean };
type Result = { width: number; height: number; size: number; file: File };

const texts = {
  es: {
    ratio: "Proporción",
    free: "Libre",
    unreadable: "No se pudo abrir esta imagen.",
    cropper: "Imagen para recortar",
    selection: "Área de recorte",
    crop: "Recortar y descargar",
    done: (size: string, bytes: string) => `Listo: ${size}, ${bytes}.`,
    failed: "No se pudo recortar. Prueba con un recorte más pequeño.",
  },
  pt: {
    ratio: "Proporção",
    free: "Livre",
    unreadable: "Não foi possível abrir esta imagem.",
    cropper: "Imagem para recortar",
    selection: "Área de corte",
    crop: "Recortar e baixar",
    done: (size: string, bytes: string) => `Pronto: ${size}, ${bytes}.`,
    failed: "Não foi possível recortar. Tente um corte menor.",
  },
  en: {
    ratio: "Aspect ratio",
    free: "Free",
    unreadable: "This image could not be opened.",
    cropper: "Image to crop",
    selection: "Crop area",
    crop: "Crop and download",
    done: (size: string, bytes: string) => `Done: ${size}, ${bytes}.`,
    failed: "It could not be cropped. Try a smaller crop.",
  },
};

function dimensions(size: { width: number; height: number }) {
  return `${size.width} × ${size.height} px`;
}

export default function ImageCrop({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [picture, setPicture] = useState<Picture>();
  const [preset, setPreset] = useState<Preset>("free");
  const [crop, setCrop] = useState<Crop>();
  const [result, setResult] = useState<Result>();
  const [failed, setFailed] = useState(false);
  const latest = useRef<string | undefined>(undefined);
  const ratio = presetRatio(preset);
  const url = picture?.url;

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  useEffect(() => {
    return () => {
      latest.current = undefined;
    };
  }, []);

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
      setPicture({
        id: pictureId,
        file,
        url: URL.createObjectURL(opened.blob),
        source: opened.source,
        preview: opened.preview,
      });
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
      const file = new File([cropped.blob], croppedName(picture.file.name, cropped.format, lang), { type: cropped.blob.type });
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
        lang={lang}
        picture={{ id: picture.id, name: picture.file.name, url: picture.url, preview: picture.preview }}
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
