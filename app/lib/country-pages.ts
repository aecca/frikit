import type { Aliases } from "./aliases";
import { type Country, countries } from "./country";
import { byLang, type Lang, localPath, type Localized } from "./paths";
import type { ToolId } from "./types";

export type SourceLink = { url: string; text: string };

export type SourceSite = { name: string; url: string } | { name: string; links: SourceLink[] };

export type SourceRow = { label: string; sites: SourceSite[] };

export type SourceGroup = { key: string; label: string; rows: SourceRow[] };

export type CountrySources = { groups: SourceGroup[]; checked: string; data: string };

export type CountryTool = { id: ToolId; fragment: string };

export const countryNames: Record<Country, Localized<string>> = {
  PE: { es: "Perú", pt: "Peru", en: "Peru" },
  MX: { es: "México", pt: "México", en: "Mexico" },
  CO: { es: "Colombia", pt: "Colômbia", en: "Colombia" },
  AR: { es: "Argentina", pt: "Argentina", en: "Argentina" },
  CL: { es: "Chile", pt: "Chile", en: "Chile" },
  EC: { es: "Ecuador", pt: "Equador", en: "Ecuador" },
  BR: { es: "Brasil", pt: "Brasil", en: "Brazil" },
  UY: { es: "Uruguay", pt: "Uruguai", en: "Uruguay" },
};

export const countryHeadings: Record<Country, Localized<string>> = {
  PE: { es: "Herramientas para Perú", pt: "Ferramentas para o Peru", en: "Tools for Peru" },
  MX: { es: "Herramientas para México", pt: "Ferramentas para o México", en: "Tools for Mexico" },
  CO: { es: "Herramientas para Colombia", pt: "Ferramentas para a Colômbia", en: "Tools for Colombia" },
  AR: { es: "Herramientas para Argentina", pt: "Ferramentas para a Argentina", en: "Tools for Argentina" },
  CL: { es: "Herramientas para Chile", pt: "Ferramentas para o Chile", en: "Tools for Chile" },
  EC: { es: "Herramientas para Ecuador", pt: "Ferramentas para o Equador", en: "Tools for Ecuador" },
  BR: { es: "Herramientas para Brasil", pt: "Ferramentas para o Brasil", en: "Tools for Brazil" },
  UY: { es: "Herramientas para Uruguay", pt: "Ferramentas para o Uruguai", en: "Tools for Uruguay" },
};

export const countrySlugs: Record<Country, Localized<string>> = {
  PE: { es: "peru", pt: "peru", en: "peru" },
  MX: { es: "mexico", pt: "mexico", en: "mexico" },
  CO: { es: "colombia", pt: "colombia", en: "colombia" },
  AR: { es: "argentina", pt: "argentina", en: "argentina" },
  CL: { es: "chile", pt: "chile", en: "chile" },
  EC: { es: "ecuador", pt: "equador", en: "ecuador" },
  BR: { es: "brasil", pt: "brasil", en: "brazil" },
  UY: { es: "uruguay", pt: "uruguai", en: "uruguay" },
};

const threeLetterCodes: Record<Country, string> = { PE: "per", MX: "mex", CO: "col", AR: "arg", CL: "chl", EC: "ecu", BR: "bra", UY: "ury" };

export function countryCodes(country: Country) {
  return [country.toLowerCase(), threeLetterCodes[country]];
}

export function countryAliases(country: Country): Aliases {
  return byLang(() => countryCodes(country));
}

export function countryPath(lang: Lang, country: Country) {
  return localPath(lang, countrySlugs[country][lang]);
}

export function countryAlternates(country: Country): Localized<string> {
  return byLang((lang) => countryPath(lang, country));
}

export function countryAt(lang: Lang, pathname: string): Country | undefined {
  const clean = pathname.replace(/\.data$/, "").replace(/(.)\/+$/, "$1");
  return countries.find((country) => countryPath(lang, country) === clean);
}

export function countryPagePaths(lang: Lang) {
  return countries.map((country) => countryPath(lang, country));
}
