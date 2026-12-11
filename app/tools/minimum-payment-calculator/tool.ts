import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "minimum-payment-calculator",
  category: "calculators",
  icon: "credit-card",
  slug: { es: "pago-minimo-tarjeta", pt: "pagamento-minimo-cartao", en: "credit-card-minimum-payment" },
  countries: ["MX", "PE", "other"],
} satisfies ToolInfo;
