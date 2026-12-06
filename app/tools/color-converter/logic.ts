export type Rgb = { r: number; g: number; b: number };

export type Oklch = { l: number; c: number; h: number };

export type Color = { rgb: Rgb; oklch: Oklch; alpha: number; inGamut: boolean };

export const formats = ["hex", "rgb", "hsl", "oklch"] as const;

export type Format = (typeof formats)[number];

export type Formatted = Record<Format, string>;

export type Contrast = { ratio: number; aa: { normal: boolean; large: boolean }; aaa: { normal: boolean; large: boolean } };

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

function trim(value: number, digits: number) {
  const rounded = Number(value.toFixed(digits));
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

function toLinear(channel: number) {
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function toGamma(channel: number) {
  const sign = channel < 0 ? -1 : 1;
  const value = Math.abs(channel);
  return sign * (value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055);
}

export function rgbToOklch({ r, g, b }: Rgb): Oklch {
  const [red, green, blue] = [r, g, b].map(toLinear);
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bAxis = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const chroma = Math.hypot(a, bAxis);
  const hue = chroma < 1e-4 ? 0 : ((Math.atan2(bAxis, a) * 180) / Math.PI + 360) % 360;
  return { l: lightness, c: chroma < 1e-4 ? 0 : chroma, h: hue };
}

export function oklchToRgb({ l, c, h }: Oklch): Rgb {
  const angle = (h * Math.PI) / 180;
  const a = c * Math.cos(angle);
  const b = c * Math.sin(angle);
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: toGamma(4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short),
    g: toGamma(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short),
    b: toGamma(-0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short),
  };
}

const tolerance = 1e-4;

function inSrgb({ r, g, b }: Rgb) {
  return [r, g, b].every((channel) => channel >= -tolerance && channel <= 1 + tolerance);
}

function clip({ r, g, b }: Rgb): Rgb {
  return { r: clamp(r), g: clamp(g), b: clamp(b) };
}

function distance(first: Oklch, second: Oklch) {
  const angle = (value: Oklch) => (value.h * Math.PI) / 180;
  const da = first.c * Math.cos(angle(first)) - second.c * Math.cos(angle(second));
  const db = first.c * Math.sin(angle(first)) - second.c * Math.sin(angle(second));
  return Math.hypot(first.l - second.l, da, db);
}

export function toSrgb(color: Oklch): Rgb {
  if (color.l >= 1) return { r: 1, g: 1, b: 1 };
  if (color.l <= 0) return { r: 0, g: 0, b: 0 };
  const exact = oklchToRgb(color);
  if (inSrgb(exact)) return clip(exact);
  const noticeable = 0.02;
  let clipped = clip(exact);
  if (distance(rgbToOklch(clipped), color) < noticeable) return clipped;
  let low = 0;
  let high = color.c;
  let lowInGamut = true;
  while (high - low > 1e-4) {
    const current = { ...color, c: (low + high) / 2 };
    const candidate = oklchToRgb(current);
    if (lowInGamut && inSrgb(candidate)) {
      low = current.c;
      continue;
    }
    clipped = clip(candidate);
    const gap = distance(rgbToOklch(clipped), current);
    if (gap < noticeable) {
      if (noticeable - gap < 1e-4) return clipped;
      lowInGamut = false;
      low = current.c;
    } else {
      high = current.c;
    }
  }
  return clipped;
}

export function rgbToHsl({ r, g, b }: Rgb) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (delta < 1e-9) return { h: 0, s: 0, l: lightness };
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  const sector = max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return { h: sector * 60, s: saturation, l: lightness };
}

export function hslToRgb(h: number, s: number, l: number): Rgb {
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const sector = (((h % 360) + 360) % 360) / 60;
  const second = chroma * (1 - Math.abs((sector % 2) - 1));
  const [r, g, b] =
    sector < 1
      ? [chroma, second, 0]
      : sector < 2
        ? [second, chroma, 0]
        : sector < 3
          ? [0, chroma, second]
          : sector < 4
            ? [0, second, chroma]
            : sector < 5
              ? [second, 0, chroma]
              : [chroma, 0, second];
  const offset = l - chroma / 2;
  return { r: r + offset, g: g + offset, b: b + offset };
}

const number = String.raw`[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?`;

function readNumber(text: string, percentScale: number): number | null {
  const match = new RegExp(String.raw`^(${number})(%?)$`, "i").exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  return match[2] ? (value / 100) * percentScale : value;
}

function readAlpha(text: string | undefined) {
  if (text === undefined) return 1;
  const value = readNumber(text, 1);
  return value === null ? null : clamp(value);
}

function readHue(text: string): number | null {
  if (text.toLowerCase() === "none") return 0;
  const match = new RegExp(String.raw`^(${number})(deg|grad|rad|turn)?$`, "i").exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  const unit = (match[2] ?? "deg").toLowerCase();
  const degrees = unit === "grad" ? value * 0.9 : unit === "rad" ? (value * 180) / Math.PI : unit === "turn" ? value * 360 : value;
  return ((degrees % 360) + 360) % 360;
}

function splitArguments(body: string): { values: string[]; alpha?: string } | null {
  const trimmed = body.trim();
  if (trimmed.includes(",")) {
    const parts = trimmed.split(/\s*,\s*/);
    if (parts.length !== 3 && parts.length !== 4) return null;
    return { values: parts.slice(0, 3), alpha: parts[3] };
  }
  const [main, alpha, extra] = trimmed.split(/\s*\/\s*/);
  if (extra !== undefined) return null;
  const values = main.split(/\s+/);
  if (values.length !== 3) return null;
  return { values, alpha };
}

function fromRgb(rgb: Rgb, alpha: number): Color {
  return { rgb, oklch: rgbToOklch(rgb), alpha, inGamut: true };
}

function readHex(text: string): Color | null {
  const match = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(text);
  if (!match) return null;
  const digits = match[1].length <= 4 ? [...match[1]].map((digit) => digit + digit).join("") : match[1];
  const [r, g, b, a = 255] = (digits.match(/../g) ?? []).map((pair) => Number.parseInt(pair, 16));
  return fromRgb({ r: r / 255, g: g / 255, b: b / 255 }, a / 255);
}

function readFunction(text: string): Color | null {
  const match = /^(rgba?|hsla?|oklch)\(\s*(.*?)\s*\)$/i.exec(text);
  const bare = match ? null : /^\d/.test(text) ? splitArguments(text) : null;
  const name = match ? match[1].toLowerCase() : bare ? "rgb" : null;
  const parts = match ? splitArguments(match[2]) : bare;
  if (!name || !parts) return null;
  const alpha = readAlpha(parts.alpha);
  if (alpha === null) return null;
  const [first, second, third] = parts.values;
  if (name.startsWith("rgb")) {
    const channels = [first, second, third].map((value) => readNumber(value, 255));
    if (channels.some((value) => value === null)) return null;
    const [r, g, b] = channels.map((value) => clamp((value ?? 0) / 255));
    return fromRgb({ r, g, b }, alpha);
  }
  if (name.startsWith("hsl")) {
    const hue = readHue(first);
    const saturation = readNumber(second.replace(/%$/, ""), 1);
    const lightness = readNumber(third.replace(/%$/, ""), 1);
    if (hue === null || saturation === null || lightness === null) return null;
    return fromRgb(hslToRgb(hue, clamp(saturation / 100), clamp(lightness / 100)), alpha);
  }
  const lightness = readNumber(first, 1);
  const chroma = readNumber(second, 0.4);
  const hue = readHue(third);
  if (lightness === null || chroma === null || hue === null) return null;
  const oklch = { l: clamp(lightness), c: Math.max(0, chroma), h: chroma <= 0 ? 0 : hue };
  const exact = oklchToRgb(oklch);
  const inGamut = inSrgb(exact);
  return { rgb: inGamut ? clip(exact) : toSrgb(oklch), oklch, alpha, inGamut };
}

export function parseColor(text: string): Color | null {
  const compact = text.trim().replace(/;$/, "").trim();
  if (!compact) return null;
  return readHex(compact) ?? readFunction(compact);
}

function byte(value: number) {
  return Math.round(clamp(value) * 255);
}

function alphaText(alpha: number) {
  return trim(alpha, 3);
}

export function formatColor({ rgb, oklch, alpha }: Color): Formatted {
  const opaque = alpha >= 1;
  const bytes = [rgb.r, rgb.g, rgb.b].map(byte);
  const hexDigits = [...bytes, ...(opaque ? [] : [Math.round(alpha * 255)])];
  const hsl = rgbToHsl(rgb);
  const hslParts = [trim(hsl.h, 1), `${trim(hsl.s * 100, 1)}%`, `${trim(hsl.l * 100, 1)}%`];
  const oklchParts = `${trim(oklch.l * 100, 2)}% ${trim(oklch.c, 4)} ${trim(oklch.c === 0 ? 0 : oklch.h, 2)}`;
  return {
    hex: `#${hexDigits.map((value) => value.toString(16).padStart(2, "0")).join("")}`,
    rgb: opaque ? `rgb(${bytes.join(", ")})` : `rgba(${bytes.join(", ")}, ${alphaText(alpha)})`,
    hsl: opaque ? `hsl(${hslParts.join(", ")})` : `hsla(${hslParts.join(", ")}, ${alphaText(alpha)})`,
    oklch: opaque ? `oklch(${oklchParts})` : `oklch(${oklchParts} / ${alphaText(alpha)})`,
  };
}

export function opaqueHex({ rgb }: Color) {
  return `#${[rgb.r, rgb.g, rgb.b].map((value) => byte(value).toString(16).padStart(2, "0")).join("")}`;
}

function luminance({ r, g, b }: Rgb) {
  const [red, green, blue] = [r, g, b].map((channel) => toLinear(byte(channel) / 255));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function over(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  return {
    r: top.r * alpha + bottom.r * (1 - alpha),
    g: top.g * alpha + bottom.g * (1 - alpha),
    b: top.b * alpha + bottom.b * (1 - alpha),
  };
}

const white: Rgb = { r: 1, g: 1, b: 1 };

export function contrast(foreground: Color, background: Color): Contrast {
  const back = over(background.rgb, background.alpha, white);
  const front = over(foreground.rgb, foreground.alpha, back);
  const [light, dark] = [luminance(front), luminance(back)].sort((first, second) => second - first);
  const ratio = (light + 0.05) / (dark + 0.05);
  return {
    ratio: Math.floor(ratio * 100) / 100,
    aa: { normal: ratio >= 4.5, large: ratio >= 3 },
    aaa: { normal: ratio >= 7, large: ratio >= 4.5 },
  };
}
