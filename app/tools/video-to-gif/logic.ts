import { withExtension } from "~/lib/files";
import type { Span } from "~/lib/media/timeline";

const gifWidths = [320, 480, 640];
const gifRates = [10, 20, 25];
export const gifQuality = 90;
const firstSeconds = 3;

const megabyte = 1024 * 1024;
const memoryFactor = 9;

export function widthChoices(sourceWidth: number) {
  const choices: number[] = [];
  for (const width of gifWidths.map((preset) => Math.min(preset, Math.round(sourceWidth)))) {
    const last = choices.at(-1);
    if (last === undefined || width >= last * 1.15) choices.push(width);
  }
  return choices;
}

export function gifHeight(width: number, source: { width: number; height: number }) {
  return Math.max(1, Math.round((width * source.height) / source.width));
}

export function defaultWidth(choices: number[], source: { width: number; height: number }) {
  return choices.filter((width) => width <= 480 && gifHeight(width, source) <= 640).at(-1) ?? choices[0];
}

export function rateChoices(frameRate: number | null) {
  const choices = gifRates.filter((rate) => frameRate === null || rate <= frameRate + 1);
  return choices.length > 0 ? choices : gifRates.slice(0, 1);
}

export function memoryBudget(deviceMemory?: number) {
  const gigabytes = deviceMemory && deviceMemory > 0 ? deviceMemory : 4;
  return Math.min(1024, Math.max(128, gigabytes * 128)) * megabyte;
}

export function frameBudget(width: number, height: number, budget: number) {
  return Math.max(2, Math.floor(budget / (width * height * 4 * memoryFactor)));
}

export function longestSpan(width: number, height: number, fps: number, budget: number) {
  return Math.floor((frameBudget(width, height, budget) / fps) * 10) / 10;
}

export function openingSpan(duration: number, longest: number): Span {
  return [0, Math.min(duration, firstSeconds, longest)];
}

export function fitSpan([start, end]: Span, longest: number): Span {
  return end - start > longest ? [start, start + longest] : [start, end];
}

export function gifName(fileName: string) {
  return withExtension(fileName, "gif");
}

export function gifDimensions(header: Uint8Array) {
  const signature = String.fromCharCode(...header.subarray(0, 6));
  if (header.length < 10 || (signature !== "GIF89a" && signature !== "GIF87a")) return null;
  return { width: header[6] | (header[7] << 8), height: header[8] | (header[9] << 8) };
}
