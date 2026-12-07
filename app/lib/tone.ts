import type { CSSProperties } from "react";
import type { Category } from "~/lib/types";

export function tone(category: Category) {
  return { "--tone": `var(--tone-${category})` } as CSSProperties;
}
