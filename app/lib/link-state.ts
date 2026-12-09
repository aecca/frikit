import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useBrowserValue } from "./browser";
import { decimalOf, numberLocale, parseNumber, useNumberLocale } from "./numbers";
import type { Lang } from "./paths";

export type Field<Value> = {
  read: (text: string, locale: string) => Value | undefined;
  write: (value: Value, locale: string) => string | undefined;
};

export type Fields<Values> = { [Key in keyof Values]-?: Field<Values[Key]> };

export type Parse = (text: string, locale: string) => number | null;

const plain = /^-?\d+(?:\.\d+)?$/;

export function plainNumber(value: number) {
  const text = String(value);
  return plain.test(text) ? text : undefined;
}

export function isPlainNumber(text: string) {
  return text.length <= 30 && plain.test(text);
}

export function shownNumber(text: string, locale: string) {
  return text.replace(".", decimalOf(locale));
}

export function numberText(parse: Parse = parseNumber): Field<string> {
  return {
    write: (value, locale) => {
      if (!value.trim()) return "";
      const number = parse(value, locale);
      return number === null ? undefined : plainNumber(number);
    },
    read: (text, locale) => {
      if (!text) return "";
      if (!isPlainNumber(text)) return undefined;
      const shown = shownNumber(text, locale);
      return parse(shown, locale) === Number(text) ? shown : undefined;
    },
  };
}

export function choice<Option extends string>(options: readonly Option[]): Field<Option> {
  return {
    write: (value) => value,
    read: (text) => options.find((option) => option === text),
  };
}

export const flag: Field<boolean> = {
  write: (value) => (value ? "1" : "0"),
  read: (text) => (text === "1" ? true : text === "0" ? false : undefined),
};

export function isDay(text: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === text;
}

export const day: Field<string> = {
  write: (value) => (value === "" || isDay(value) ? value : undefined),
  read: (text) => (text === "" || isDay(text) ? text : undefined),
};

export function shortText(longest: number, valid: (text: string) => boolean = () => true): Field<string> {
  const accepted = (text: string) => text.length <= longest && valid(text);
  return {
    write: (value) => (accepted(value) ? value : undefined),
    read: (text) => (accepted(text) ? text : undefined),
  };
}

function escape(text: string) {
  return encodeURIComponent(text)
    .replace(/[!'()]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
    .replaceAll("%20", "+")
    .replaceAll("%2C", ",")
    .replaceAll("%3A", ":")
    .replaceAll("%2F", "/");
}

export function writeLink<Values>(fields: Fields<Values>, values: Partial<Values>, locale: string) {
  const pairs: string[] = [];
  for (const key in fields) {
    const value = values[key];
    if (value === undefined) continue;
    const text = fields[key].write(value, locale);
    if (text !== undefined) pairs.push(`${key}=${escape(text)}`);
  }
  return pairs.join("&");
}

export function readLink<Values>(fields: Fields<Values>, fragment: string, locale: string) {
  const params = new URLSearchParams(fragment.replace(/^#/, ""));
  const found: Partial<Values> = {};
  for (const key in fields) {
    const text = params.get(key);
    const value = text === null ? undefined : fields[key].read(text, locale);
    if (value !== undefined) found[key] = value;
  }
  return found;
}

export function linkFragment<Values>(fields: Fields<Values>, values: Partial<Values>, defaults: Partial<Values>, locale: string) {
  const full = writeLink(fields, values, locale);
  return full && full !== writeLink(fields, defaults, locale) ? `#${full}` : "";
}

export function replaceFragment(path: string, fragment: string) {
  const { pathname, search, hash } = window.location;
  if (pathname !== path || hash === fragment) return;
  try {
    window.history.replaceState(window.history.state, "", `${pathname}${search}${fragment}`);
  } catch {
    return;
  }
}

function pageAddress() {
  return `${window.location.origin}${window.location.pathname}`;
}

export function useLinkState<Values>({
  lang,
  fields,
  values,
  defaults,
  apply,
}: {
  lang: Lang;
  fields: Fields<Values>;
  values: Partial<Values>;
  defaults: Partial<Values>;
  apply: (found: Partial<Values>) => void;
}) {
  const locale = useNumberLocale(lang);
  const full = writeLink(fields, values, locale);
  const fragment = linkFragment(fields, values, defaults, locale);
  const page = useBrowserValue(pageAddress, "");
  const [reads, setReads] = useState(0);
  const adopted = useRef("");
  const shown = useRef("");

  const take = useEffectEvent((changed: boolean) => {
    const { hash } = window.location;
    const found = readLink(fields, hash, numberLocale(lang));
    if (Object.keys(found).length > 0 || (changed && !hash)) apply(found);
    setReads((count) => count + 1);
  });

  useEffect(() => {
    take(false);
    const onHashChange = () => take(true);
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    const round = `${reads} ${locale}`;
    if (adopted.current !== round) {
      adopted.current = round;
      shown.current = fragment;
      return;
    }
    if (fragment === shown.current) return;
    shown.current = fragment;
    const path = window.location.pathname;
    const timer = setTimeout(() => replaceFragment(path, fragment), 400);
    return () => clearTimeout(timer);
  }, [fragment, reads, locale]);

  return page && (full ? `${page}#${full}` : page);
}
