import type { CSSProperties } from "react";

export const stage = "relative grid w-full justify-items-center [container-type:inline-size]";

export const checkers = "bg-[repeating-conic-gradient(oklch(0_0_0/6%)_0_25%,transparent_0_50%)] bg-size-[16px_16px]";

export function fitStage(ratio: number): CSSProperties {
  return { width: `min(100cqw, var(--stage-h, 70dvh) * ${ratio})`, aspectRatio: ratio };
}
