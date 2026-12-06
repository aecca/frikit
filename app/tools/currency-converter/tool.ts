import { ArrowLeftRight } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "currency-converter",
  category: "calculators",
  icon: ArrowLeftRight,
  layout: "workspace",
  slug: {
    es: "tipo-de-cambio-dolar",
    pt: "cambio-dolar-hoje",
    en: "usd-exchange-rate",
  },
};
