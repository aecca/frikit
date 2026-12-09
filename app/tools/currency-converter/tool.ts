import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "currency-converter",
  category: "calculators",
  icon: "currency-dollar",
  slug: {
    es: "tipo-de-cambio-dolar",
    pt: "cambio-dolar-hoje",
    en: "usd-exchange-rate",
  },
  internet: "always",
} satisfies ToolInfo;
