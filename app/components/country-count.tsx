import type { ReactNode } from "react";
import { byView, countIn } from "~/lib/country";
import type { ToolInfo } from "~/lib/types";

export function CountryCount({ tools, children }: { tools: readonly ToolInfo[]; children: (count: number) => ReactNode }) {
  const variants = byView((view) => countIn(tools, view));
  if (variants.length === 1) return children(variants[0].value);
  return variants.map((variant) => (
    <span key={variant.in} data-in={variant.in}>
      {children(variant.value)}
    </span>
  ));
}
