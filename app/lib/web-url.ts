const base = 36;
const tMin = 1;
const tMax = 26;
const skew = 38;
const damp = 700;

function adapt(delta: number, points: number, first: boolean) {
  let k = 0;
  let next = first ? Math.floor(delta / damp) : delta >> 1;
  next += Math.floor(next / points);
  while (next > ((base - tMin) * tMax) >> 1) {
    next = Math.floor(next / (base - tMin));
    k += base;
  }
  return Math.floor(k + ((base - tMin + 1) * next) / (next + skew));
}

function digitOf(code: number) {
  if (code >= 48 && code <= 57) return code - 22;
  if (code >= 65 && code <= 90) return code - 65;
  if (code >= 97 && code <= 122) return code - 97;
  return base;
}

function decodePunycode(input: string) {
  const split = input.lastIndexOf("-");
  const output = split > 0 ? [...input.slice(0, split)].map((char) => char.codePointAt(0) ?? 0) : [];
  if (output.some((code) => code >= 0x80)) return null;
  let n = 128;
  let bias = 72;
  let i = 0;
  let index = split > 0 ? split + 1 : 0;
  while (index < input.length) {
    const old = i;
    let weight = 1;
    for (let k = base; ; k += base) {
      if (index >= input.length) return null;
      const digit = digitOf(input.charCodeAt(index++));
      if (digit >= base) return null;
      i += digit * weight;
      const threshold = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (digit < threshold) break;
      weight *= base - threshold;
    }
    const length = output.length + 1;
    bias = adapt(i - old, length, old === 0);
    n += Math.floor(i / length);
    i %= length;
    if (n > 0x10ffff) return null;
    output.splice(i, 0, n);
    i++;
  }
  return String.fromCodePoint(...output);
}

export function readableHost(host: string) {
  return host
    .split(".")
    .map((label) => (label.toLowerCase().startsWith("xn--") ? (decodePunycode(label.slice(4)) ?? label) : label))
    .join(".");
}

export function readableText(text: string) {
  return text.replace(/(?:%[89a-f][0-9a-f])+/gi, (sequence) => {
    try {
      const decoded = decodeURIComponent(sequence);
      return /[\p{C}\p{Z}]/u.test(decoded) ? sequence : decoded;
    } catch {
      return sequence;
    }
  });
}

export function webAddress(text: string) {
  const trimmed = text.trim();
  if (!trimmed || /\s/.test(trimmed) || /^\.{0,2}\/(?!\/)/.test(trimmed)) return null;
  const written = /^(?:[a-z][a-z\d+.-]*:\/\/|https?:|mailto:|tel:|sms:|javascript:|data:|blob:|file:|ftp:)/i.test(trimmed)
    ? trimmed
    : `https://${trimmed.replace(/^\/\//, "")}`;
  try {
    const url = new URL(written);
    return (url.protocol === "https:" || url.protocol === "http:") && /^[^.]+(?:\.[^.]+)+\.?$/.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

export function readableUrl(href: string) {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return href;
  }
  if (url.username || url.password || (url.protocol !== "https:" && url.protocol !== "http:")) return href;
  const port = url.port ? `:${url.port}` : "";
  return `${url.protocol}//${readableHost(url.hostname)}${port}${readableText(url.pathname + url.search + url.hash)}`;
}
