import { baseName, extensionOf } from "~/lib/files";
import type { Point, Size } from "~/lib/geometry";
import { formatOfType, type ImageFormat, imageFormats } from "~/lib/image";

export const positions = [
  "top-left",
  "top-center",
  "top-right",
  "middle-left",
  "middle-center",
  "middle-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;

export type Position = (typeof positions)[number];
export type Kind = "text" | "logo";

export const textHeight = 100;
export const tileAngle = -Math.PI / 6;
export const tiledRotation = -30;

const textShare = 0.3;
const marginShare = 0.04;
const largest = 0.9;

export function isPosition(value: unknown): value is Position {
  return typeof value === "string" && positions.some((position) => position === value);
}

export function radians(degrees: number) {
  return (degrees * Math.PI) / 180;
}

export function turnedSize(size: Size, angle: number): Size {
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  return { width: size.width * cos + size.height * sin, height: size.width * sin + size.height * cos };
}

export function rotationWhenTiled(tiled: boolean, rotation: number) {
  if (tiled && rotation === 0) return tiledRotation;
  if (!tiled && rotation === tiledRotation) return 0;
  return rotation;
}

export function markSize(image: Size, mark: Size, kind: Kind, scale: number, angle = 0): Size {
  const short = Math.min(image.width, image.height);
  const factor =
    kind === "text" ? (scale * short * textShare) / mark.height : (scale * short) / Math.max(mark.width, mark.height);
  const width = mark.width * factor;
  const height = mark.height * factor;
  const turned = turnedSize({ width, height }, angle);
  const fit = Math.min(1, (image.width * largest) / turned.width, (image.height * largest) / turned.height);
  return { width: width * fit, height: height * fit };
}

export function placeMark(image: Size, mark: Size, position: Position): Point {
  const margin = Math.min(image.width, image.height) * marginShare;
  const [row, column] = position.split("-");
  const x = column === "left" ? margin : column === "right" ? image.width - mark.width - margin : (image.width - mark.width) / 2;
  const y = row === "top" ? margin : row === "bottom" ? image.height - mark.height - margin : (image.height - mark.height) / 2;
  return { x, y };
}

export function tileStep(mark: Size): Size {
  const gap = Math.max(mark.width, mark.height) * 0.5;
  return { width: mark.width + gap, height: mark.height + gap };
}

export function tileCenters(image: Size, mark: Size, angle = tileAngle): Point[] {
  const step = tileStep(mark);
  const reach = Math.hypot(image.width, image.height) / 2;
  const radius = Math.hypot(mark.width, mark.height) / 2;
  const rows = Math.ceil(reach / step.height) + 1;
  const columns = Math.ceil(reach / step.width) + 1;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const centers: Point[] = [];
  for (let row = -rows; row <= rows; row += 1) {
    for (let column = -columns; column <= columns; column += 1) {
      const x = column * step.width + (Math.abs(row) % 2 === 1 ? step.width / 2 : 0);
      const y = row * step.height;
      const left = image.width / 2 + x * cos - y * sin;
      const top = image.height / 2 + x * sin + y * cos;
      if (left < -radius || top < -radius || left > image.width + radius || top > image.height + radius) continue;
      centers.push({ x, y });
    }
  }
  return centers;
}

const formatsByExtension: Record<string, ImageFormat> = {
  jpg: "jpeg",
  jpeg: "jpeg",
  jpe: "jpeg",
  jfif: "jpeg",
  png: "png",
  webp: "webp",
  gif: "png",
  bmp: "png",
};

export function outputFormat(type: string, name: string): ImageFormat {
  if (type === "image/gif" || type === "image/bmp") return "png";
  return formatOfType(type) ?? formatsByExtension[extensionOf(name)] ?? "jpeg";
}

export function outputName(name: string, format: ImageFormat, suffix: string) {
  return `${baseName(name)}-${suffix}.${imageFormats[format].extension}`;
}
