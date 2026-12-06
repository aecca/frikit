import { Receipt } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "vat-calculator",
  category: "calculators",
  icon: Receipt,
  slug: { es: "calcular-iva", pt: "calcular-iva", en: "vat-calculator" },
  name: { es: "Calculadora de IVA", pt: "Calculadora de IVA", en: "VAT calculator" },
  description: {
    es: "Suma o quita el IVA, IGV o ITBIS de un monto según tu país.",
    pt: "Some ou tire o IVA de um valor com a taxa de cada país.",
    en: "Add or remove VAT from an amount with your country's rate.",
  },
  keywords: {
    es: ["sacar el iva", "calcular igv", "quitar el iva", "precio sin iva", "itbis", "itbms", "isv", "base imponible"],
    pt: ["calcular iva", "tirar o iva", "valor sem iva", "imposto sobre valor agregado"],
    en: ["add vat", "remove vat", "price without vat", "igv peru", "iva mexico"],
  },
} satisfies ToolInfo;
