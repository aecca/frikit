import type { CSSProperties } from "react";

export const stage = "relative grid w-full justify-items-center [container-type:inline-size]";

export function fitStage(ratio: number): CSSProperties {
  return { width: `min(100cqw, var(--stage-h, 70dvh) * ${ratio})`, aspectRatio: ratio };
}
