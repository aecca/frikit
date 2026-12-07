import type { SourcePage } from "./extract";
import { estimateWidth, type Measure } from "./layout";
import { type Comparison, compareDocuments } from "./logic";

export type Request = { left: SourcePage[]; right: SourcePage[] };

export type Reply = { comparison: Comparison } | { failed: true };

const families = /^[\p{L}\p{N} ,_-]+$/u;

function canvasMeasure(): Measure {
  if (typeof OffscreenCanvas === "undefined") return estimateWidth;
  const context = new OffscreenCanvas(1, 1).getContext("2d");
  if (!context) return estimateWidth;
  const widths = new Map<string, number>();
  let current = "";
  return (char, family) => {
    const key = `${family}\u0000${char}`;
    let width = widths.get(key);
    if (width === undefined) {
      if (family !== current) {
        context.font = `100px ${families.test(family) ? family : "sans-serif"}`;
        current = family;
      }
      width = context.measureText(char).width / 100;
      widths.set(key, width);
    }
    return width;
  };
}

self.addEventListener("message", ({ data }: MessageEvent<Request>) => {
  try {
    self.postMessage({ comparison: compareDocuments(data.left, data.right, canvasMeasure()) } satisfies Reply);
  } catch {
    self.postMessage({ failed: true } satisfies Reply);
  }
});
