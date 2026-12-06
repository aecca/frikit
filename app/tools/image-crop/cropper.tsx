import {
  ImageCropper,
  type ImageCropperCropChangeDetails,
  type ImageCropperController,
  ImageCropperGrid,
  ImageCropperHandle,
  ImageCropperImage,
  ImageCropperSelection,
  ImageCropperViewport,
} from "@ui-sdk/react/image-cropper";
import { cn } from "cn";
import type { CSSProperties } from "react";
import { useMessages } from "~/i18n/context";
import { type Crop, shownSize } from "~/lib/crop";
import type { Size } from "~/lib/geometry";
import { straightenScale } from "./logic";

type Position = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const positions: Position[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const handleBase =
  "size-8 rounded-sm outline-none pointer-coarse:size-11 focus-visible:shadow-[0_0_0_4px_rgb(0_0_0/0.45)] focus-visible:ring-2 focus-visible:ring-white before:absolute before:border-white before:drop-shadow-[0_0_1px_rgb(0_0_0/0.7)]";

const edgeMark = "before:rounded-full before:bg-white";

const handleClasses: Record<Position, string> = {
  nw: "before:top-0 before:left-0 before:size-3.5 before:border-t-3 before:border-l-3",
  ne: "-translate-x-full before:top-0 before:right-0 before:size-3.5 before:border-t-3 before:border-r-3",
  sw: "-translate-y-full before:bottom-0 before:left-0 before:size-3.5 before:border-b-3 before:border-l-3",
  se: "-translate-x-full -translate-y-full before:right-0 before:bottom-0 before:size-3.5 before:border-r-3 before:border-b-3",
  n: `-translate-x-1/2 before:top-0 before:left-1/2 before:h-[3px] before:w-4 before:-translate-x-1/2 ${edgeMark}`,
  s: `-translate-x-1/2 -translate-y-full before:bottom-0 before:left-1/2 before:h-[3px] before:w-4 before:-translate-x-1/2 ${edgeMark}`,
  e: `-translate-x-full -translate-y-1/2 before:top-1/2 before:right-0 before:h-4 before:w-[3px] before:-translate-y-1/2 ${edgeMark}`,
  w: `-translate-y-1/2 before:top-1/2 before:left-0 before:h-4 before:w-[3px] before:-translate-y-1/2 ${edgeMark}`,
};

const thirds = ["left-1/3 inset-y-0 w-px", "left-2/3 inset-y-0 w-px", "top-1/3 inset-x-0 h-px", "top-2/3 inset-x-0 h-px"];

export function Cropper({
  url,
  name,
  preview,
  crop,
  ratio,
  angle,
  controller,
  onCropChange,
}: {
  url: string;
  name: string;
  preview: Size;
  crop?: Crop;
  ratio?: number;
  angle: number;
  controller: ImageCropperController;
  onCropChange: (crop: Crop, details: ImageCropperCropChangeDetails) => void;
}) {
  const messages = useMessages();
  const t = messages.tools["image-crop"].ui;
  const corners = messages.components.photoCropper.corners;
  const frame = shownSize(preview, crop?.rotation ?? 0);
  const frameRatio = frame.width / frame.height;

  function handleLabel(position: Position) {
    return position.length === 2 ? corners[position as keyof typeof corners] : t.edges[position as keyof typeof t.edges];
  }

  return (
    <ImageCropper
      aria-label={t.cropper}
      src={url}
      aspectRatio={ratio}
      crop={crop}
      onCropChange={onCropChange}
      controller={controller}
      maxZoom={100}
      minWidth={8}
      minHeight={8}
      className="relative grid min-h-[min(60dvh,32rem)] flex-1 place-items-center [container-type:size] @max-2xl/main:aspect-(--ratio) @max-2xl/main:max-h-[65dvh] @max-2xl/main:min-h-0 @max-2xl/main:flex-none"
      style={{ "--ratio": frameRatio } as CSSProperties}
    >
      <ImageCropperViewport
        className="[container-type:size] data-loading:animate-pulse data-loading:rounded-md data-loading:bg-muted"
        style={{ width: `min(100cqw, 100cqh * ${frameRatio})`, aspectRatio: frameRatio }}
      >
        <ImageCropperImage alt={name} className="opacity-0" />
        {crop && <Straightened url={url} crop={crop} angle={angle} frame={frame} />}
        <ImageCropperSelection
          aria-label={t.selection}
          className="border border-white/90 shadow-[0_0_0_9999px_rgb(0_0_0/0.5)] outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <ImageCropperGrid className="hidden data-dragging:block">
            {thirds.map((line) => (
              <span key={line} className={cn("absolute bg-white/45", line)} />
            ))}
          </ImageCropperGrid>
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 hidden bg-[linear-gradient(to_right,rgb(255_255_255/0.35)_1px,transparent_1px),linear-gradient(to_bottom,rgb(255_255_255/0.35)_1px,transparent_1px)] bg-size-[12.5%_12.5%] [[data-workspace]:has([data-straighten]:active)_&]:block"
          />
        </ImageCropperSelection>
        {positions.map((position) => (
          <ImageCropperHandle
            key={position}
            position={position}
            aria-label={handleLabel(position)}
            className={cn(handleBase, handleClasses[position])}
          />
        ))}
      </ImageCropperViewport>
    </ImageCropper>
  );
}

function Straightened({ url, crop, angle, frame }: { url: string; crop: Crop; angle: number; frame: Size }) {
  const turned = crop.rotation % 180 !== 0;
  const scale = straightenScale(frame, angle);
  return (
    <img
      src={url}
      alt=""
      aria-hidden
      draggable={false}
      className="pointer-events-none absolute top-1/2 left-1/2 max-w-none select-none"
      style={{
        width: turned ? "100cqh" : "100cqw",
        height: turned ? "100cqw" : "100cqh",
        transform: `translate(-50%, -50%) rotate(${angle}deg) scale(${crop.flipX ? -scale : scale}, ${crop.flipY ? -scale : scale}) rotate(${crop.rotation}deg)`,
      }}
    />
  );
}
