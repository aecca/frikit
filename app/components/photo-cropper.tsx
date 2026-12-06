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
import { useMessages } from "~/i18n/context";
import type { Crop } from "~/lib/crop";
import type { Size } from "~/lib/geometry";

type Corner = "nw" | "ne" | "sw" | "se";

const corners: Corner[] = ["nw", "ne", "sw", "se"];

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
  picture,
  label,
  selectionLabel,
  ratio,
  crop,
  onCropChange,
  overlay,
}: {
  picture: CropPicture;
  label: string;
  selectionLabel: string;
  ratio?: number;
  crop?: Crop;
  onCropChange: (crop: Crop, details: ImageCropperCropChangeDetails) => void;
  overlay?: ReactNode;
}) {
  const t = useMessages().components.photoCropper;

  if (!picture.url || !picture.preview) {
    return (
      <div className="grid min-h-64 flex-1 place-items-center text-sm text-muted-foreground">{t.reading}</div>
    );
  }

  const pictureRatio = picture.preview.width / picture.preview.height;

  return (
    <ImageCropper
      key={picture.id}
      aria-label={label}
      src={picture.url}
      aspectRatio={ratio}
      crop={crop}
      onCropChange={onCropChange}
      maxZoom={100}
      className="relative grid min-h-[min(60dvh,32rem)] flex-1 place-items-center [container-type:size] @max-2xl/main:aspect-(--ratio) @max-2xl/main:max-h-[65dvh] @max-2xl/main:min-h-0 @max-2xl/main:flex-none"
      style={{ "--ratio": pictureRatio } as CSSProperties}
    >
      <ImageCropperViewport style={{ width: `min(100cqw, 100cqh * ${pictureRatio})`, aspectRatio: pictureRatio }}>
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
  );
}
