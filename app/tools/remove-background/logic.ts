import type { Format } from "~/lib/background/engine";
import { baseName } from "~/lib/files";

export type Background = "transparent" | "white" | "color";

export function exportFormat(background: Background, chosen: Format): Format {
  return background === "transparent" ? "png" : chosen;
}

export function outputName(name: string, format: Format, suffix: string) {
  return `${baseName(name)}-${suffix}.${format === "jpeg" ? "jpg" : "png"}`;
}
