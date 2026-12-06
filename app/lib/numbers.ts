import { useLanguagesValue } from "./browser";
import type { Lang } from "./paths";

const fallbackLocale: Record<Lang, string> = { es: "es-419", pt: "pt-BR", en: "en-US" };

export function numberLocale(lang: Lang) {
  if (typeof navigator === "undefined") return fallbackLocale[lang];
  return navigator.languages.find((locale) => locale.split("-")[0] === lang) ?? fallbackLocale[lang];
}

export function useNumberLocale(lang: Lang) {
  return useLanguagesValue(() => numberLocale(lang), fallbackLocale[lang]);
}

export function formatNumber(value: number, locale: string, maximumFractionDigits = 2) {
  return value.toLocaleString(locale, { maximumFractionDigits });
}

function decimalSeparator(locale: string) {
  return new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === "decimal")?.value ?? ".";
}

export function parseNumber(text: string, locale: string): number | null {
  const compact = text.trim().replace(/[\s  ]/g, "").replace(/^\+/, "");
  if (!compact) return null;
  const commas = compact.split(",").length - 1;
  const dots = compact.split(".").length - 1;
  let normalized = compact;
  if (commas > 0 && dots > 0) {
    const decimal = compact.lastIndexOf(",") > compact.lastIndexOf(".") ? "," : ".";
    const group = decimal === "," ? "." : ",";
    normalized = compact.split(group).join("").replace(decimal, ".");
  } else if (commas + dots > 1) {
    normalized = compact.replace(/[.,]/g, "");
  } else if (commas + dots === 1) {
    const separator = commas ? "," : ".";
    const integerPart = compact.slice(0, compact.indexOf(separator)).replace(/^-/, "");
    const digitsAfter = compact.length - compact.indexOf(separator) - 1;
    const isGroup = separator !== decimalSeparator(locale) && digitsAfter === 3 && /^[1-9]\d{0,2}$/.test(integerPart);
    normalized = isGroup ? compact.replace(separator, "") : compact.replace(separator, ".");
  }
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(normalized)) return null;
  return Number(normalized);
}
