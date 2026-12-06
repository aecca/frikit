import { CalendarDays } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "business-days",
  category: "calculators",
  icon: CalendarDays,
  slug: { es: "calcular-dias-habiles", pt: "calcular-dias-uteis", en: "business-days-calculator" },
  name: { es: "Calculadora de días hábiles", pt: "Calculadora de dias úteis", en: "Business days calculator" },
  description: {
    es: "Cuenta días hábiles entre fechas o calcula un plazo con los feriados de tu país.",
    pt: "Conte dias úteis entre datas ou calcule um prazo com os feriados do seu país.",
    en: "Count business days between dates or find a deadline, with national holidays.",
  },
  keywords: {
    es: [
      "días hábiles entre dos fechas",
      "sumar días hábiles",
      "contar días hábiles",
      "plazo en días hábiles",
      "feriados nacionales",
      "días festivos",
      "días laborables",
    ],
    pt: ["dias úteis entre duas datas", "somar dias úteis", "contar dias úteis", "prazo em dias úteis", "feriados nacionais"],
    en: ["working days calculator", "business days between dates", "add business days", "public holidays"],
  },
} satisfies ToolInfo;
