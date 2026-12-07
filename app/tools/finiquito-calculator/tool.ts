import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "finiquito-calculator",
  category: "calculators",
  icon: "handshake",
  slug: { es: "calcular-finiquito", pt: "calcular-rescisao-mexico", en: "mexico-severance-calculator" },
  countries: ["MX"],
} satisfies ToolInfo;
