import type { Aliases } from "./aliases";
import { byLang, type Lang, type Localized, toolPath } from "./paths";
import type { ToolId } from "./types";

export type LandingId = "invoice-excel";

export type Landing = { id: LandingId; tool: ToolId; slug: Localized<string>; aliases: Aliases };

export const landings: Landing[] = [
  {
    id: "invoice-excel",
    tool: "invoice-xml",
    slug: { es: "facturas-xml-a-excel", pt: "faturas-xml-para-excel", en: "invoice-xml-to-excel" },
    aliases: { es: ["xml-a-excel", "cfdi-a-excel"], pt: ["xml-para-excel"], en: ["xml-to-excel", "cfdi-to-excel"] },
  },
];

export function findLanding(lang: Lang, slug: string | undefined) {
  return landings.find((landing) => landing.slug[lang] === slug);
}

export function landingHref(landing: Landing, lang: Lang) {
  return toolPath(lang, landing.slug[lang]);
}

export function landingAlternates(landing: Landing): Localized<string> {
  return byLang((lang) => landingHref(landing, lang));
}
