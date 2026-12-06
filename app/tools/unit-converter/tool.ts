import { ArrowRightLeft } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "unit-converter",
  category: "calculators",
  icon: ArrowRightLeft,
  slug: { es: "conversor-de-unidades", pt: "conversor-de-unidades", en: "unit-converter" },
  name: { es: "Conversor de unidades", pt: "Conversor de unidades", en: "Unit converter" },
  description: {
    es: "Convierte medidas de longitud, peso, temperatura, volumen, área y velocidad.",
    pt: "Converta comprimento, peso, temperatura, volume, área e velocidade.",
    en: "Convert length, weight, temperature, volume, area and speed units.",
  },
  keywords: {
    es: [
      "pulgadas a centímetros",
      "libras a kilos",
      "fahrenheit a celsius",
      "galones a litros",
      "millas a kilómetros",
      "convertir medidas",
    ],
    pt: [
      "polegadas para centímetros",
      "libras para quilos",
      "fahrenheit para celsius",
      "galões para litros",
      "milhas para quilômetros",
      "converter medidas",
    ],
    en: ["inches to cm", "pounds to kg", "fahrenheit to celsius", "gallons to liters", "miles to km", "convert units"],
  },
} satisfies ToolInfo;
