import { decodeBase64 } from "~/lib/base64";
import { formatJson } from "~/lib/json";
import { readText } from "~/lib/text";

export type Section = "header" | "payload";

export type JwtProblem = "parts" | "encrypted" | "base64" | "json";

export type Decoded = { data: Record<string, unknown>; text: string };

export type Jwt =
  | { ok: true; header: Decoded; payload: Decoded; signed: boolean }
  | { ok: false; problem: JwtProblem; section?: Section };

export const claims = ["iss", "sub", "aud", "iat", "nbf", "exp"] as const;

export type Claim = (typeof claims)[number];

export const dateClaims = new Set<Claim>(["iat", "nbf", "exp"]);

export type Validity = "valid" | "expired" | "early" | "open";

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 86400],
  ["month", 30 * 86400],
  ["day", 86400],
  ["hour", 3600],
  ["minute", 60],
  ["second", 1],
];

function section(part: string): Decoded | JwtProblem {
  const decoded = decodeBase64(part);
  const text = decoded.ok ? readText(decoded.bytes) : null;
  if (text === null || !text.trim()) return "base64";
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return "json";
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return "json";
  const pretty = formatJson(text, "two");
  return { data: data as Record<string, unknown>, text: pretty.valid ? pretty.text : JSON.stringify(data, null, 2) };
}

export function cleanToken(input: string) {
  return input
    .trim()
    .replace(/^(?:authorization:\s*)?bearer\s+/i, "")
    .replace(/^["']|["']$/g, "")
    .replace(/\s+/g, "");
}

export function decodeJwt(input: string): Jwt {
  const parts = cleanToken(input).split(".");
  if (parts.length === 5) return { ok: false, problem: "encrypted" };
  if (parts.length !== 3 || !parts[0] || !parts[1]) return { ok: false, problem: "parts" };
  const header = section(parts[0]);
  if (typeof header === "string") return { ok: false, problem: header, section: "header" };
  const payload = section(parts[1]);
  if (typeof payload === "string") return { ok: false, problem: payload, section: "payload" };
  return { ok: true, header, payload, signed: parts[2] !== "" && header.data.alg !== "none" };
}

export function claimTime(payload: Record<string, unknown>, claim: Claim) {
  const value = payload[claim];
  return typeof value === "number" && Number.isFinite(value) && Math.abs(value) < 8.64e12 ? value * 1000 : null;
}

export function validity(payload: Record<string, unknown>, now: number): Validity {
  const expires = claimTime(payload, "exp");
  const starts = claimTime(payload, "nbf");
  if (expires !== null && now >= expires) return "expired";
  if (starts !== null && now < starts) return "early";
  return expires === null ? "open" : "valid";
}

export function relative(from: number, to: number): { value: number; unit: Intl.RelativeTimeFormatUnit } {
  const seconds = (to - from) / 1000;
  const [unit, size] = units.find(([, length]) => Math.abs(seconds) >= length) ?? units[units.length - 1];
  return { value: Math.sign(seconds) * Math.round(Math.abs(seconds) / size) || 0, unit };
}
