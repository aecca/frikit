import { parseNumber } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";

export const currencies = [
  "ARS",
  "BOB",
  "BRL",
  "CLP",
  "COP",
  "CRC",
  "DOP",
  "EUR",
  "GBP",
  "GTQ",
  "HNL",
  "MXN",
  "NIO",
  "PAB",
  "PEN",
  "PYG",
  "USD",
  "UYU",
  "VES",
] as const;

export type Currency = (typeof currencies)[number];

export type Money = Currency | "none";

export const moneys: readonly Money[] = [...currencies, "none"];

export type Style = "invoice" | "text";

export type Amount = { units: number; cents: number };

export type Problem = "number" | "negative" | "range";

export type Reading = { kind: "empty" } | { kind: "problem"; problem: Problem } | { kind: "amount"; amount: Amount };

type Gender = "m" | "f";

type Noun = readonly [one: string, many: string];

type Names = Record<Lang, Noun>;

type CurrencyWords = { gender: Gender; unit: Names; cents?: Names; symbol: string };

function same(one: string, many: string): Names {
  return { es: [one, many], pt: [one, many], en: [one, many] };
}

const centavo = same("centavo", "centavos");
const centimo: Names = { es: ["céntimo", "céntimos"], pt: ["cêntimo", "cêntimos"], en: ["céntimo", "céntimos"] };
const centesimo = same("centésimo", "centésimos");
const peso = same("peso", "pesos");

const currencyWords: Record<Currency, CurrencyWords> = {
  ARS: { gender: "m", unit: peso, cents: centavo, symbol: "$" },
  BOB: { gender: "m", unit: same("boliviano", "bolivianos"), cents: centavo, symbol: "Bs" },
  BRL: {
    gender: "m",
    unit: { es: ["real", "reales"], pt: ["real", "reais"], en: ["real", "reais"] },
    cents: centavo,
    symbol: "R$",
  },
  CLP: { gender: "m", unit: peso, symbol: "$" },
  COP: { gender: "m", unit: peso, cents: centavo, symbol: "$" },
  CRC: { gender: "m", unit: same("colón", "colones"), cents: centimo, symbol: "₡" },
  DOP: { gender: "m", unit: peso, cents: centavo, symbol: "RD$" },
  EUR: {
    gender: "m",
    unit: same("euro", "euros"),
    cents: { es: ["céntimo", "céntimos"], pt: ["cêntimo", "cêntimos"], en: ["cent", "cents"] },
    symbol: "€",
  },
  GBP: {
    gender: "f",
    unit: { es: ["libra", "libras"], pt: ["libra", "libras"], en: ["pound", "pounds"] },
    cents: { es: ["penique", "peniques"], pt: ["pêni", "pence"], en: ["penny", "pence"] },
    symbol: "£",
  },
  GTQ: {
    gender: "m",
    unit: { es: ["quetzal", "quetzales"], pt: ["quetzal", "quetzais"], en: ["quetzal", "quetzales"] },
    cents: centavo,
    symbol: "Q",
  },
  HNL: { gender: "m", unit: same("lempira", "lempiras"), cents: centavo, symbol: "L" },
  MXN: { gender: "m", unit: peso, cents: centavo, symbol: "$" },
  NIO: { gender: "m", unit: same("córdoba", "córdobas"), cents: centavo, symbol: "C$" },
  PAB: { gender: "m", unit: same("balboa", "balboas"), cents: centesimo, symbol: "B/." },
  PEN: { gender: "m", unit: same("sol", "soles"), cents: centimo, symbol: "S/" },
  PYG: {
    gender: "m",
    unit: { es: ["guaraní", "guaraníes"], pt: ["guarani", "guaranis"], en: ["guaraní", "guaraníes"] },
    symbol: "₲",
  },
  USD: {
    gender: "m",
    unit: { es: ["dólar", "dólares"], pt: ["dólar", "dólares"], en: ["dollar", "dollars"] },
    cents: { es: ["centavo", "centavos"], pt: ["centavo", "centavos"], en: ["cent", "cents"] },
    symbol: "US$",
  },
  UYU: { gender: "m", unit: peso, cents: centesimo, symbol: "$" },
  VES: { gender: "m", unit: same("bolívar", "bolívares"), cents: centimo, symbol: "Bs." },
};

const hundredths: Names = { es: ["centésimo", "centésimos"], pt: ["centésimo", "centésimos"], en: ["hundredth", "hundredths"] };

const joiners: Record<Lang, string> = { es: "con", pt: "e", en: "and" };

export const maxUnits = 999_999_999_999;

export function hasCents(money: Money) {
  return money === "none" || currencyWords[money].cents !== undefined;
}

export function stylesFor(lang: Lang): Style[] {
  return lang === "pt" ? ["text"] : ["invoice", "text"];
}

type One = "un" | "uno" | "una";

const esSmall = [
  "cero",
  "uno",
  "dos",
  "tres",
  "cuatro",
  "cinco",
  "seis",
  "siete",
  "ocho",
  "nueve",
  "diez",
  "once",
  "doce",
  "trece",
  "catorce",
  "quince",
  "dieciséis",
  "diecisiete",
  "dieciocho",
  "diecinueve",
  "veinte",
  "veintiuno",
  "veintidós",
  "veintitrés",
  "veinticuatro",
  "veinticinco",
  "veintiséis",
  "veintisiete",
  "veintiocho",
  "veintinueve",
];
const esTens = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const esHundreds = ["", "", "doscient", "trescient", "cuatrocient", "quinient", "seiscient", "setecient", "ochocient", "novecient"];
const twentyOne: Record<One, string> = { un: "veintiún", uno: "veintiuno", una: "veintiuna" };

function esBelow100(n: number, one: One) {
  if (n === 1) return one;
  if (n === 21) return twentyOne[one];
  if (n < 30) return esSmall[n];
  const unit = n % 10;
  const tens = esTens[Math.floor(n / 10)];
  return unit ? `${tens} y ${unit === 1 ? one : esSmall[unit]}` : tens;
}

function esBelow1000(n: number, gender: Gender, one: One) {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds === 1) parts.push(rest ? "ciento" : "cien");
  else if (hundreds) parts.push(esHundreds[hundreds] + (gender === "f" ? "as" : "os"));
  if (rest) parts.push(esBelow100(rest, one));
  return parts.join(" ");
}

function esBelowMillion(n: number, gender: Gender, one: One) {
  const thousands = Math.floor(n / 1000);
  const rest = n % 1000;
  const parts: string[] = [];
  if (thousands === 1) parts.push("mil");
  else if (thousands) parts.push(`${esBelow1000(thousands, gender, gender === "f" ? "una" : "un")} mil`);
  if (rest) parts.push(esBelow1000(rest, gender, one));
  return parts.join(" ");
}

function spanish(n: number, gender: Gender, beforeNoun: boolean) {
  if (n === 0) return "cero";
  const millions = Math.floor(n / 1_000_000);
  const rest = n % 1_000_000;
  const parts: string[] = [];
  if (millions) parts.push(`${esBelowMillion(millions, "m", "un")} ${millions === 1 ? "millón" : "millones"}`);
  if (rest) parts.push(esBelowMillion(rest, gender, gender === "f" ? "una" : beforeNoun ? "un" : "uno"));
  return parts.join(" ");
}

const ptSmall = [
  "zero",
  "um",
  "dois",
  "três",
  "quatro",
  "cinco",
  "seis",
  "sete",
  "oito",
  "nove",
  "dez",
  "onze",
  "doze",
  "treze",
  "quatorze",
  "quinze",
  "dezesseis",
  "dezessete",
  "dezoito",
  "dezenove",
];
const ptTens = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const ptHundreds = ["", "", "duzent", "trezent", "quatrocent", "quinhent", "seiscent", "setecent", "oitocent", "novecent"];

function ptUnit(n: number, gender: Gender) {
  if (gender === "f" && n === 1) return "uma";
  if (gender === "f" && n === 2) return "duas";
  return ptSmall[n];
}

function ptBelow1000(n: number, gender: Gender) {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds === 1) parts.push(rest ? "cento" : "cem");
  else if (hundreds) parts.push(ptHundreds[hundreds] + (gender === "f" ? "as" : "os"));
  if (rest >= 20) {
    parts.push(ptTens[Math.floor(rest / 10)]);
    if (rest % 10) parts.push(ptUnit(rest % 10, gender));
  } else if (rest) {
    parts.push(ptUnit(rest, gender));
  }
  return parts.join(" e ");
}

function portuguese(n: number, gender: Gender) {
  if (n === 0) return "zero";
  const classes = [
    { value: Math.floor(n / 1e9), say: (v: number) => `${ptBelow1000(v, "m")} ${v === 1 ? "bilhão" : "bilhões"}` },
    { value: Math.floor(n / 1e6) % 1000, say: (v: number) => `${ptBelow1000(v, "m")} ${v === 1 ? "milhão" : "milhões"}` },
    { value: Math.floor(n / 1000) % 1000, say: (v: number) => (v === 1 ? "mil" : `${ptBelow1000(v, gender)} mil`) },
    { value: n % 1000, say: (v: number) => ptBelow1000(v, gender) },
  ].filter((group) => group.value > 0);
  return classes
    .map((group, index) => {
      if (index === 0) return group.say(group.value);
      const last = index === classes.length - 1;
      const joiner = last && (group.value < 100 || group.value % 100 === 0) ? " e " : " ";
      return joiner + group.say(group.value);
    })
    .join("");
}

const enSmall = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const enTens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const enScales = [
  [1e9, "billion"],
  [1e6, "million"],
  [1e3, "thousand"],
] as const;

function enBelow1000(n: number) {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds) parts.push(`${enSmall[hundreds]} hundred`);
  if (rest >= 20) parts.push(enTens[Math.floor(rest / 10)] + (rest % 10 ? `-${enSmall[rest % 10]}` : ""));
  else if (rest) parts.push(enSmall[rest]);
  return parts.join(" ");
}

function english(n: number) {
  if (n === 0) return "zero";
  const parts: string[] = [];
  let rest = n;
  for (const [size, name] of enScales) {
    const count = Math.floor(rest / size);
    if (count) parts.push(`${enBelow1000(count)} ${name}`);
    rest %= size;
  }
  if (rest) parts.push(enBelow1000(rest));
  return parts.join(" ");
}

export function numberWords(n: number, lang: Lang, gender: Gender = "m", beforeNoun = false) {
  if (lang === "es") return spanish(n, gender, beforeNoun);
  if (lang === "pt") return portuguese(n, gender);
  return english(n);
}

function counted(n: number, lang: Lang, gender: Gender, noun: Noun) {
  const of = lang !== "en" && n >= 1_000_000 && n % 1_000_000 === 0 ? " de" : "";
  return `${numberWords(n, lang, gender, true)}${of} ${n === 1 ? noun[0] : noun[1]}`;
}

function written({ units, cents }: Amount, money: Money, lang: Lang) {
  if (money === "none") {
    const whole = numberWords(units, lang);
    if (!cents) return whole;
    const part = counted(cents, lang, "m", hundredths[lang]);
    return units ? `${whole} ${joiners[lang]} ${part}` : part;
  }
  const currency = currencyWords[money];
  const whole = counted(units, lang, currency.gender, currency.unit[lang]);
  if (!cents || !currency.cents) return whole;
  const part = counted(cents, lang, "m", currency.cents[lang]);
  return units ? `${whole} ${joiners[lang]} ${part}` : part;
}

function invoice(amount: Amount, money: Money, lang: Lang) {
  const fraction = `${String(amount.cents).padStart(2, "0")}/100`;
  if (money === "none") return `${numberWords(amount.units, lang)} ${joiners[lang]} ${fraction}`;
  const currency = currencyWords[money];
  if (!currency.cents) return written(amount, money, lang);
  if (money === "MXN" && lang === "es") return `${counted(amount.units, lang, "m", currency.unit.es)} ${fraction} M.N.`;
  return `${numberWords(amount.units, lang, currency.gender)} ${joiners[lang]} ${fraction} ${currency.unit[lang][1]}`;
}

export function amountInWords(amount: Amount, money: Money, lang: Lang, style: Style) {
  return style === "invoice" && lang !== "pt" ? invoice(amount, money, lang) : written(amount, money, lang);
}

export function upper(text: string, lang: Lang) {
  return text.toLocaleUpperCase(lang);
}

function withoutSymbols(text: string) {
  return text
    .trim()
    .replace(/\u2212/g, "-")
    .replace(/^(?:[^\d\s.,+-]+[.,]?\s*)+/, "")
    .replace(/\s*[^\d\s.,+-][^\d]*$/, "");
}

export function readAmount(text: string, locale: string, money: Money = "none"): Reading {
  if (!text.trim()) return { kind: "empty" };
  const value = parseNumber(withoutSymbols(text), locale);
  if (value === null) return { kind: "problem", problem: "number" };
  if (value < 0) return { kind: "problem", problem: "negative" };
  if (value >= maxUnits + 1) return { kind: "problem", problem: "range" };
  const [whole, fraction] = value.toFixed(6).split(".");
  let units = Number(whole);
  let cents = 0;
  if (hasCents(money)) {
    cents = Number(fraction.slice(0, 2)) + (fraction[2] >= "5" ? 1 : 0);
    if (cents === 100) {
      units += 1;
      cents = 0;
    }
  } else if (fraction[0] >= "5") {
    units += 1;
  }
  if (units > maxUnits) return { kind: "problem", problem: "range" };
  return { kind: "amount", amount: { units, cents } };
}

export function amountValue({ units, cents }: Amount) {
  return Number(`${units}.${String(cents).padStart(2, "0")}`);
}

export function formatAmount(amount: Amount, money: Money, locale: string) {
  const digits = hasCents(money) ? 2 : 0;
  const number = amountValue(amount).toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return money === "none" ? number : `${currencyWords[money].symbol} ${number}`;
}

const regionCurrencies: Record<string, Currency> = {
  AR: "ARS",
  BO: "BOB",
  BR: "BRL",
  CL: "CLP",
  CO: "COP",
  CR: "CRC",
  DO: "DOP",
  EC: "USD",
  SV: "USD",
  PR: "USD",
  US: "USD",
  ES: "EUR",
  PT: "EUR",
  GB: "GBP",
  GT: "GTQ",
  HN: "HNL",
  MX: "MXN",
  NI: "NIO",
  PA: "PAB",
  PE: "PEN",
  PY: "PYG",
  UY: "UYU",
  VE: "VES",
};

const fallbackCurrencies: Record<Lang, Currency> = { es: "PEN", pt: "BRL", en: "USD" };

function regionOf(tag: string) {
  try {
    return new Intl.Locale(tag).region;
  } catch {
    return undefined;
  }
}

export function currencyFromLanguages(languages: readonly string[], lang: Lang): Currency {
  for (const tag of languages) {
    const currency = regionCurrencies[regionOf(tag) ?? ""];
    if (currency) return currency;
  }
  return fallbackCurrencies[lang];
}
