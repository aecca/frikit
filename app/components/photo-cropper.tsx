import {
  ImageCropper,
  type ImageCropperCropChangeDetails,
  ImageCropperGrid,
  ImageCropperHandle,
  ImageCropperImage,
  ImageCropperSelection,
  ImageCropperViewport,
} from "@ui-sdk/react/image-cropper";
import type { CSSProperties, ReactNode } from "react";
import type { Crop } from "~/lib/crop";
import type { Size } from "~/lib/geometry";
import type { Lang, Localized } from "~/lib/paths";

type Corner = "nw" | "ne" | "sw" | "se";

const corners: Corner[] = ["nw", "ne", "sw", "se"];

const texts: Localized<{ reading: string; corners: Record<Corner, string> }> = {
  es: {
    reading: "Leyendo…",
    corners: {
      nw: "Esquina superior izquierda",
      ne: "Esquina superior derecha",
      sw: "Esquina inferior izquierda",
      se: "Esquina inferior derecha",
    },
  },
  pt: {
    reading: "Lendo…",
    corners: {
      nw: "Canto superior esquerdo",
      ne: "Canto superior direito",
      sw: "Canto inferior esquerdo",
      se: "Canto inferior direito",
    },
  },
  en: {
    reading: "Reading…",
    corners: {
      nw: "Top left corner",
      ne: "Top right corner",
      sw: "Bottom left corner",
      se: "Bottom right corner",
    },
  },
};

const handleClass =
  "size-8 rounded-sm outline-none pointer-coarse:size-11 focus-visible:shadow-[0_0_0_4px_rgb(0_0_0/0.45)] focus-visible:ring-2 focus-visible:ring-white before:absolute before:size-3.5 before:border-white before:drop-shadow-[0_0_1px_rgb(0_0_0/0.7)]";

const cornerClasses: Record<Corner, string> = {
  nw: "before:top-0 before:left-0 before:border-t-3 before:border-l-3",
  ne: "-translate-x-full before:top-0 before:right-0 before:border-t-3 before:border-r-3",
  sw: "-translate-y-full before:bottom-0 before:left-0 before:border-b-3 before:border-l-3",
  se: "-translate-x-full -translate-y-full before:right-0 before:bottom-0 before:border-r-3 before:border-b-3",
};

type CropPicture = { id: string; name: string; url?: string; preview?: Size };

export function PhotoCropper({
  lang,
  picture,
  label,
  selectionLabel,
  ratio,
  crop,
  onCropChange,
  overlay,
}: {
  lang: Lang;
  picture: CropPicture;
  label: string;
  selectionLabel: string;
  ratio?: number;
  crop?: Crop;
  onCropChange: (crop: Crop, details: ImageCropperCropChangeDetails) => void;
  overlay?: ReactNode;
}) {
  const t = texts[lang];

  if (!picture.url || !picture.preview) {
    return (
      <div className="grid h-64 place-items-center rounded-xl bg-muted text-sm text-muted-foreground">{t.reading}</div>
    );
  }

  return (
    <div
      className="grid rounded-xl bg-muted p-4 sm:p-6"
      style={{ "--picture-ratio": `${picture.preview.width} / ${picture.preview.height}` } as CSSProperties}
    >
      <ImageCropper
        key={picture.id}
        aria-label={label}
        src={picture.url}
        aspectRatio={ratio}
        crop={crop}
        onCropChange={onCropChange}
        maxZoom={100}
        className="grid place-items-center"
      >
        <ImageCropperViewport className="aspect-[var(--image-cropper-aspect-ratio,var(--picture-ratio))] w-[min(100%,calc(32rem*var(--image-cropper-aspect-ratio,var(--picture-ratio))))]">
          <ImageCropperImage alt={picture.name} className="data-loading:invisible" />
          <ImageCropperSelection
            aria-label={selectionLabel}
            className="border border-white/90 shadow-[0_0_0_9999px_rgb(0_0_0/0.5)] outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {overlay ?? (
              <ImageCropperGrid className="hidden data-dragging:block">
                <span className="absolute inset-y-0 left-1/3 w-px bg-white/40" />
                <span className="absolute inset-y-0 left-2/3 w-px bg-white/40" />
                <span className="absolute inset-x-0 top-1/3 h-px bg-white/40" />
                <span className="absolute inset-x-0 top-2/3 h-px bg-white/40" />
              </ImageCropperGrid>
            )}
          </ImageCropperSelection>
          {corners.map((position) => (
            <ImageCropperHandle
              key={position}
              position={position}
              aria-label={t.corners[position]}
              className={`${handleClass} ${cornerClasses[position]}`}
            />
          ))}
        </ImageCropperViewport>
      </ImageCropper>
    </div>
  );
}
