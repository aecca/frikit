import { type Dispatch, type SetStateAction, useEffect, useEffectEvent, useState } from "react";
import { useParams } from "react-router";
import { useLang } from "~/i18n/context";
import type { Paper } from "~/tools/excel-to-pdf/book";
import type { Fit, Gridlines, Margins, Orientation as SheetOrientation } from "~/tools/excel-to-pdf/layout";
import type { Output as CompressOutput } from "~/tools/image-compress/logic";
import type { PageOrientation, PageSize } from "~/tools/images-to-pdf/logic";
import type { SplitMode } from "~/tools/pdf-split/logic";
import type { PageFormat, PageQuality } from "~/tools/pdf-to-images/logic";
import type { Preset as VideoPreset } from "~/tools/video-compress/logic";
import type { Target as VideoTarget } from "~/tools/video-convert/logic";
import type { Encoding } from "./codecs/types";
import type { SizeLimit } from "./intent";
import { findLanding } from "./landings";
import { choice, type Field, type Fields, flag, plainNumber, readLink, replaceFragment, writeLink } from "./link-state";
import type { Settings as AudioSettings } from "./media/audio-conversion";
import type { CompressLevel } from "./mupdf/types";
import { type PlanStep, planStep } from "./plan";
import type { ToolId } from "./types";

const units: Record<SizeLimit["unit"], number> = { KB: 1_000, MB: 1_000_000 };

export function sizeLimit(value: number | null, unit: SizeLimit["unit"]): SizeLimit | undefined {
  return value !== null && Number.isFinite(value) && value > 0 ? { value, unit, bytes: Math.round(value * units[unit]) } : undefined;
}

export const sizeField: Field<SizeLimit> = {
  write: ({ value, unit }) => {
    const text = value > 0 ? plainNumber(value) : undefined;
    return text === undefined ? undefined : `${text}${unit}`;
  },
  read: (text) => {
    const match = /^(\d{1,6}(?:\.\d{1,3})?)\s?([km]b)$/i.exec(text);
    return match ? sizeLimit(Number(match[1]), match[2].toLowerCase() === "mb" ? "MB" : "KB") : undefined;
  },
};

export function wholeField(min: number, max: number, step = 1): Field<number> {
  const valid = (value: number) => Number.isInteger(value) && value >= min && value <= max && (value - min) % step === 0;
  return {
    write: (value) => (valid(value) ? String(value) : undefined),
    read: (text) => (/^\d{1,5}$/.test(text) && valid(Number(text)) ? Number(text) : undefined),
  };
}

export function formatField<Format extends string>(formats: readonly Format[]): Field<Format> {
  const named = (format: string) => (format === "jpeg" ? "jpg" : format);
  return {
    write: (value) => (formats.includes(value) ? named(value) : undefined),
    read: (text) => formats.find((format) => format === text.toLowerCase() || named(format) === text.toLowerCase()),
  };
}

const pagePart = /^(?:\d{1,5}(?:-\d{0,5})?|-\d{1,5})$/;

function pageParts(text: string) {
  const parts = text
    .replace(/[‐-―−]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .split(/[\s,;]+/)
    .filter(Boolean);
  return parts.length <= 50 && parts.every((part) => pagePart.test(part)) ? parts : undefined;
}

export const pagesField: Field<string> = {
  write: (value) => pageParts(value)?.join(","),
  read: (text) => pageParts(text)?.join(", "),
};

const quality = wholeField(10, 100, 5);

const audio = {
  format: formatField<AudioSettings["target"]>(["mp3", "m4a", "wav"]),
  level: choice<AudioSettings["level"]>(["normal", "high", "max"]),
};

type AnyField = { read: (text: string, locale: string) => unknown; write: (value: never, locale: string) => string | undefined };

export const optionFields = {
  "pdf-compress": { size: sizeField, level: choice<CompressLevel>(["recommended", "strong"]) },
  "image-compress": { format: formatField<CompressOutput>(["original", "jpeg", "webp"]), quality, size: sizeField },
  "image-resize": { width: wholeField(1, 16_000), height: wholeField(1, 16_000), percent: wholeField(10, 100, 5) },
  "image-convert": { format: formatField<Encoding>(["jpeg", "png", "webp", "avif"]), quality },
  "heic-to-jpg": { quality },
  "pdf-to-images": { format: formatField<PageFormat>(["jpeg", "png"]), resolution: choice<PageQuality>(["normal", "high"]) },
  "images-to-pdf": {
    page: choice<PageSize>(["a4", "letter", "image"]),
    orientation: choice<PageOrientation>(["auto", "portrait", "landscape"]),
    margin: flag,
  },
  "excel-to-pdf": {
    paper: choice<Paper>(["a4", "letter", "legal", "a3"]),
    orientation: choice<SheetOrientation>(["auto", "portrait", "landscape"]),
    fit: choice<Fit>(["width", "page", "actual"]),
    margins: choice<Margins>(["narrow", "normal", "wide"]),
    grid: choice<Gridlines>(["file", "on", "off"]),
    titles: flag,
    headings: flag,
    area: flag,
    hidden: flag,
    numbers: flag,
  },
  "pdf-split": { mode: choice<SplitMode>(["ranges", "each"]), pages: pagesField },
  "video-convert": { format: formatField<VideoTarget>(["mp4", "webm"]) },
  "video-compress": { level: choice<VideoPreset>(["small", "balanced", "high"]) },
  "audio-convert": audio,
  "video-to-mp3": audio,
} satisfies { [Id in ToolId]?: Record<string, AnyField> };

type FieldMap = typeof optionFields;

export type OptionTool = keyof FieldMap;

export type OptionKey<Id extends OptionTool> = keyof FieldMap[Id] & string;

type FieldValue<Item> = Item extends Field<infer Value> ? Value : never;

export type ToolOptions<Id extends OptionTool> = { [Key in OptionKey<Id>]?: FieldValue<FieldMap[Id][Key]> };

export type OptionBinding<Id extends OptionTool, State> = {
  keys: readonly OptionKey<Id>[];
  start: (options: ToolOptions<Id>) => State;
  link: (state: State) => ToolOptions<Id>;
};

const linkLocale = "en";

function fieldsOf(id: OptionTool) {
  return optionFields[id] as unknown as Fields<Record<string, unknown>>;
}

export function readOptions<Id extends OptionTool>(id: Id, hash: string): ToolOptions<Id> {
  return readLink(fieldsOf(id), hash, linkLocale) as ToolOptions<Id>;
}

export function optionsText<Id extends OptionTool>(id: Id, options: ToolOptions<Id>): string {
  return writeLink(fieldsOf(id), options as Record<string, unknown>, linkLocale);
}

function pick<Id extends OptionTool>(options: ToolOptions<Id>, keys: readonly OptionKey<Id>[]): ToolOptions<Id> {
  const picked: ToolOptions<Id> = {};
  for (const key of keys) {
    if (options[key] !== undefined) picked[key] = options[key];
  }
  return picked;
}

function filled(options: object) {
  return Object.keys(options).length > 0;
}

export type OptionSources<Id extends OptionTool> = { step?: PlanStep; hash: string; preset: ToolOptions<Id> };

export function startOptions<Id extends OptionTool>(
  id: Id,
  keys: readonly OptionKey<Id>[],
  { step, hash, preset }: OptionSources<Id>,
): ToolOptions<Id> {
  const fromPlan = step ? { size: step.size, pages: step.pages, width: step.width, format: step.format } : {};
  const planned = pick(readOptions(id, optionsText(id, fromPlan as ToolOptions<Id>)), keys);
  if (filled(planned)) return planned;
  const linked = pick(readOptions(id, hash), keys);
  return filled(linked) ? linked : pick(preset, keys);
}

export function linkedHash<Id extends OptionTool>(
  id: Id,
  keys: readonly OptionKey<Id>[],
  hash: string,
  current: ToolOptions<Id>,
  defaults: ToolOptions<Id>,
): string {
  const changed = keys.filter((key) => optionsText(id, pick(current, [key])) !== optionsText(id, pick(defaults, [key])));
  const own = optionsText(id, pick(current, changed));
  const others = hash
    .replace(/^#/, "")
    .split("&")
    .filter((pair) => pair !== "" && !(keys as readonly string[]).includes(pair.split("=")[0]));
  const text = [...others, ...(own ? [own] : [])].join("&");
  return text ? `#${text}` : "";
}

const noOptions = {};

function usePreset<Id extends OptionTool>(id: Id): ToolOptions<Id> {
  const lang = useLang();
  const { slug } = useParams();
  const landing = findLanding(lang, slug);
  return landing?.tool === id && landing.preset ? (landing.preset as ToolOptions<Id>) : noOptions;
}

function browserHash() {
  return typeof window === "undefined" ? "" : window.location.hash;
}

export function useLinkedOptions<Id extends OptionTool, State>(
  id: Id,
  { keys, start, link }: OptionBinding<Id, State>,
): [State, Dispatch<SetStateAction<State>>] {
  const preset = usePreset(id);
  const [state, setState] = useState(() => start(startOptions(id, keys, { step: planStep(id), hash: browserHash(), preset })));
  const current = link(state);
  const defaults = link(start(pick(preset, keys)));
  const wanted = `${optionsText(id, pick(current, keys))} ${optionsText(id, pick(defaults, keys))}`;
  const keep = useEffectEvent((path: string) => replaceFragment(path, linkedHash(id, keys, window.location.hash, current, defaults)));

  useEffect(() => {
    const path = window.location.pathname;
    const timer = setTimeout(() => keep(path), 400);
    return () => clearTimeout(timer);
  }, [wanted]);

  return [state, setState];
}

export function useLinkedOption<Id extends OptionTool, Key extends OptionKey<Id>, Fallback extends ToolOptions<Id>[Key] | null>(
  id: Id,
  key: Key,
  fallback: Fallback,
) {
  return useLinkedOptions(id, {
    keys: [key],
    start: (options) => options[key] ?? fallback,
    link: (value) => ({ [key]: value ?? undefined }) as ToolOptions<Id>,
  });
}

type Names<Id extends OptionTool, State> = {
  [Key in OptionKey<Id>]?: { [Prop in keyof State]-?: NonNullable<ToolOptions<Id>[Key]> extends State[Prop] ? Prop : never }[keyof State];
};

export function useLinkedObject<Id extends OptionTool, State extends object>(id: Id, initial: State, names: Names<Id, State>) {
  const pairs = Object.entries(names) as [OptionKey<Id>, keyof State][];
  return useLinkedOptions(id, {
    keys: pairs.map(([key]) => key),
    start: (options) => {
      const state = { ...initial };
      for (const [key, prop] of pairs) {
        const value = options[key];
        if (value !== undefined) state[prop] = value as State[keyof State];
      }
      return state;
    },
    link: (state) => Object.fromEntries(pairs.map(([key, prop]) => [key, state[prop]])) as ToolOptions<Id>,
  });
}
