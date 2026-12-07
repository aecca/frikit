import { formatNumber, parseNumber } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import type { ToolId } from "~/lib/types";
import { formatColor, parseColor } from "~/tools/color-converter/logic";
import { amountInWords, readAmount } from "~/tools/number-to-words/logic";
import { generatePassword } from "~/tools/password-generator/logic";
import { percentOf } from "~/tools/percentage/logic";
import { qrSvg } from "~/tools/qr-code/logic";
import { readRoman, toRoman } from "~/tools/roman-numerals/logic";
import { uuidV4 } from "~/tools/uuid-generator/logic";

export type Answer = {
  tool: ToolId;
  label?: string;
  value: string;
  copy?: string;
  detail?: string;
  mono?: boolean;
  fresh?: boolean;
  swatch?: string;
  qr?: string;
};

const filler = new Set([
  "a",
  "aleatoria",
  "aleatorio",
  "an",
  "crea",
  "crear",
  "criar",
  "dame",
  "forte",
  "genera",
  "generame",
  "generar",
  "generate",
  "gerar",
  "gere",
  "make",
  "me",
  "new",
  "nova",
  "novo",
  "nueva",
  "nuevo",
  "random",
  "segura",
  "seguro",
  "strong",
  "um",
  "uma",
  "un",
  "una",
]);

const uuidWords = new Set(["uuid", "uuidv4", "guid"]);

const passwordWords = new Set(["clave", "contrasena", "password", "senha"]);

const nowWords = new Set(["epoch", "timestamp", "unix"]);

function plain(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function words(text: string) {
  return plain(text)
    .split(/\s+/)
    .filter((word) => word && !filler.has(word));
}

function percent(text: string, locale: string): Answer | null {
  const match = /^([\d.,]+)\s*%\s*(?:de|del|do|da|of)\s+([\d.,]+)$/.exec(plain(text));
  if (!match) return null;
  const share = parseNumber(match[1], locale);
  const total = parseNumber(match[2], locale);
  if (share === null || total === null) return null;
  return { tool: "percentage", value: formatNumber(percentOf(share, total), locale, 4) };
}

function roman(text: string, locale: string): Answer | null {
  const toNumerals = /^(\d+)\s+(?:en|a|em|para|in|to|into)\s+(?:(?:numeros|numerais)\s+)?roman(?:os|o|as|a)?(?:\s+numerals?)?$/.exec(plain(text));
  if (toNumerals) {
    const value = Number(toNumerals[1]);
    return value >= 1 && value <= 3999 ? { tool: "roman-numerals", value: toRoman(value) } : null;
  }
  if (!/^[IVXLCDM]{2,}$/.test(text)) return null;
  const reading = readRoman(text, locale);
  return reading.kind === "roman" ? { tool: "roman-numerals", value: String(reading.value) } : null;
}

function spelled(text: string, lang: Lang, locale: string): Answer | null {
  const match = /^([\d.,]+)\s+(?:en|em|in|to|into|por)\s+(?:letras|palabras|palavras|words|extenso)$/.exec(plain(text));
  if (!match) return null;
  const reading = readAmount(match[1], locale);
  return reading.kind === "amount" ? { tool: "number-to-words", value: amountInWords(reading.amount, "none", lang, "text") } : null;
}

function color(text: string): Answer | null {
  if (!/^(?:#[\da-f]{3,8}|(?:rgba?|hsla?|oklch)\(.+\))$/i.test(text)) return null;
  const parsed = parseColor(text);
  if (!parsed) return null;
  const formatted = formatColor(parsed);
  return { tool: "color-converter", value: formatted.hex, detail: `${formatted.rgb} · ${formatted.hsl}`, mono: true, swatch: formatted.hex };
}

function time(text: string, locale: string, now: number): Answer | null {
  const found = words(text);
  if (found.length === 1 && nowWords.has(found[0])) {
    return {
      tool: "timestamp-converter",
      value: String(Math.floor(now / 1000)),
      detail: new Date(now).toLocaleString(locale, { dateStyle: "long", timeStyle: "medium" }),
      mono: true,
      fresh: true,
    };
  }
  if (!/^\d{10}$|^\d{13}$/.test(text)) return null;
  const ms = text.length === 10 ? Number(text) * 1000 : Number(text);
  const date = new Date(ms);
  return {
    tool: "timestamp-converter",
    value: date.toLocaleString(locale, { dateStyle: "long", timeStyle: "medium" }),
    detail: date.toISOString(),
  };
}

function qr(text: string): Answer | null {
  const match = /^qr\s+(\S.*)$/i.exec(text);
  if (!match) return null;
  return { tool: "qr-code", value: match[1], qr: qrSvg(match[1], { margin: 2 }).svg };
}

function base64(text: string): Answer | null {
  const match = /^base64\s+(\S.*)$/i.exec(text);
  if (!match) return null;
  const bytes = new TextEncoder().encode(match[1]);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return { tool: "base64", value: btoa(binary), mono: true };
}

export function instantAnswer(query: string, lang: Lang, locale: string, now = Date.now()): Answer | null {
  const text = query.trim();
  if (text.length < 2) return null;
  const found = words(text);
  if (found.length === 1 && uuidWords.has(found[0])) return { tool: "uuid-generator", value: uuidV4(), mono: true, fresh: true };
  if (found.length === 1 && passwordWords.has(found[0])) {
    const value = generatePassword({ length: 16, sets: ["upper", "lower", "digits", "symbols"], avoidLookAlikes: true });
    return { tool: "password-generator", value, mono: true, fresh: true };
  }
  return (
    percent(text, locale) ??
    roman(text, locale) ??
    spelled(text, lang, locale) ??
    color(text) ??
    time(text, locale, now) ??
    qr(text) ??
    base64(text)
  );
}
