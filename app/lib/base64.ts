export const variants = ["standard", "url", "dataUrl"] as const;

export type Variant = (typeof variants)[number];

type DecodeProblem = "character" | "length";

type Decoded =
  | { ok: true; bytes: Uint8Array<ArrayBuffer>; declared?: string }
  | { ok: false; problem: DecodeProblem; found?: string; position?: number };

const chunk = 3 * 8192;

export function encodeBytes(bytes: Uint8Array, variant: Variant, type = "application/octet-stream") {
  const parts: string[] = [];
  for (let start = 0; start < bytes.length; start += chunk) {
    parts.push(btoa(String.fromCharCode(...bytes.subarray(start, start + chunk))));
  }
  const standard = parts.join("");
  if (variant === "dataUrl") return `data:${type};base64,${standard}`;
  if (variant === "url") return standard.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return standard;
}

export function encodeText(text: string, variant: Variant) {
  return encodeBytes(new TextEncoder().encode(text), variant, "text/plain;charset=utf-8");
}

export function decodeBase64(input: string): Decoded {
  const prefix = /^\s*data:([^,]*);base64,/i.exec(input);
  const start = prefix ? prefix[0].length : 0;
  const invalid = /[^A-Za-z0-9+/\-_= \t\r\n]/gu;
  invalid.lastIndex = start;
  const bad = invalid.exec(input);
  if (bad) return { ok: false, problem: "character", found: bad[0], position: bad.index + 1 };
  const body = input.slice(start).replace(/[ \t\r\n]+/g, "");
  const data = body.replace(/={1,2}$/, "");
  if (data.includes("=")) return { ok: false, problem: "character", found: "=", position: input.indexOf("=", start) + 1 };
  if (data.length % 4 === 1 || (data.length < body.length && body.length % 4 !== 0)) return { ok: false, problem: "length" };
  const standard = data.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(standard + "=".repeat((4 - (standard.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  const declared = prefix?.[1].split(";")[0].trim().toLowerCase();
  return declared ? { ok: true, bytes, declared } : { ok: true, bytes };
}
