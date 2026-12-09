import { sampleContact, sampleNames } from "~/tools/email-signature/logic";
import type { Country } from "./country";
import { kept } from "./place";
import { recordOf, remembering, storedValue, textOf } from "./stored";

export type Profile = {
  name: string;
  company: string;
  taxId: string;
  address: string;
  email: string;
  phone: string;
  website: string;
  logo: string;
  color: string;
};

export type ProfileText = Exclude<keyof Profile, "logo" | "color">;

export const profileKey = "frikit:profile";

export const profileTexts: readonly ProfileText[] = ["name", "company", "taxId", "address", "email", "phone", "website"];

export const emptyProfile: Profile = { name: "", company: "", taxId: "", address: "", email: "", phone: "", website: "", logo: "", color: "" };

const longest: Record<ProfileText, number> = { name: 200, company: 200, taxId: 100, address: 300, email: 200, phone: 60, website: 200 };

export const largestLogo = 3_000_000;

export const taxIdNames: Partial<Record<Country, string>> = {
  PE: "RUC",
  MX: "RFC",
  CO: "NIT",
  AR: "CUIT",
  CL: "RUT",
  EC: "RUC",
  BR: "CPF / CNPJ",
  UY: "RUT",
};

export const legacyKeys = {
  invoice: "frikit:invoice-generator",
  logo: "frikit:invoice-generator:logo",
  cv: "frikit:cv-builder",
  signature: "frikit:email-signature",
} as const;

const signatureSample = new Set([...sampleNames, sampleContact.company, sampleContact.email, sampleContact.phone, sampleContact.website]);

export const defaultColors = new Set(["#1f2937", sampleContact.accentHex]);

export function colorOf(value: unknown) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : "";
}

export function pngOf(value: unknown) {
  return typeof value === "string" && value.startsWith("data:image/png;base64,") && value.length <= largestLogo ? value : "";
}

export function readProfile(raw: unknown): Profile {
  const record = recordOf(raw);
  const profile = { ...emptyProfile, logo: pngOf(record.logo), color: colorOf(record.color) };
  for (const field of profileTexts) profile[field] = textOf(record[field], longest[field]);
  return profile;
}

export function isBlankProfile(profile: Profile) {
  return Object.values(profile).every((value) => value.trim() === "");
}

const labelled = /^(?:tel(?:éfono|efono|\.)?|cel(?:ular)?|whatsapp|fone|phone|e-?mail|correo|web|sitio|site)\s*:\s*/i;
const emailLine = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneLine = /^\+?[\d\s().-]{6,}$/;
const webLine = /^(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?$/i;

export function splitContact(contact: string) {
  const found = { email: "", phone: "", website: "" };
  const rest: string[] = [];
  for (const raw of contact.split("\n")) {
    const line = raw.trim().replace(labelled, "");
    if (!line) continue;
    if (!found.email && emailLine.test(line)) found.email = line;
    else if (!found.phone && phoneLine.test(line) && /\d{6,}/.test(line.replace(/\D/g, ""))) found.phone = line;
    else if (!found.website && webLine.test(line)) found.website = line;
    else rest.push(line);
  }
  return { ...found, address: rest.join(", ") };
}

export function joinContact(profile: Pick<Profile, "address" | "email" | "phone" | "website">) {
  return [profile.address, profile.email, profile.phone, profile.website].map((line) => line.trim()).filter(Boolean).join("\n");
}

function jsonAt(read: (key: string) => string | null, key: string): unknown {
  try {
    const raw = read(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function firstText(...values: unknown[]) {
  for (const value of values) {
    const text = textOf(value, 600).trim();
    if (text && !signatureSample.has(text)) return text;
  }
  return "";
}

function chosenColor(...values: unknown[]) {
  return values.map(colorOf).find((color) => color && !defaultColors.has(color)) ?? "";
}

export function legacyProfile(read: (key: string) => string | null): Profile {
  const signature = recordOf(jsonAt(read, legacyKeys.signature));
  const cv = recordOf(jsonAt(read, legacyKeys.cv));
  const invoice = recordOf(jsonAt(read, legacyKeys.invoice));
  const issuer = recordOf(invoice.issuer);
  const contact = splitContact(textOf(issuer.contact, 600));
  return readProfile({
    name: firstText(signature.fullName, cv.fullName),
    company: firstText(signature.company, issuer.name),
    taxId: firstText(issuer.taxId),
    address: contact.address,
    email: firstText(signature.email, cv.email, contact.email),
    phone: firstText(signature.phone, cv.phone, contact.phone),
    website: firstText(signature.website, cv.website, contact.website),
    logo: jsonAt(read, legacyKeys.logo),
    color: chosenColor(signature.accentHex, invoice.accent),
  });
}

const store = storedValue(profileKey, readProfile, emptyProfile);

let migrated = false;

function migrate() {
  if (migrated || typeof window === "undefined") return;
  migrated = true;
  try {
    const place = kept();
    if (place.getItem(profileKey) !== null || !remembering()) return;
    const found = legacyProfile((key) => place.getItem(key));
    if (!isBlankProfile(found)) store.set(found);
  } catch {
    return;
  }
}

export function useProfile() {
  migrate();
  return store.use();
}

export function getProfile() {
  migrate();
  return store.get();
}

export function changeProfile(next: Partial<Profile>) {
  migrate();
  store.update((current) => ({ ...current, ...next }));
}

export function keepInProfile(found: Partial<Profile>) {
  const filled = Object.fromEntries(Object.entries(found).filter(([, value]) => typeof value === "string" && value.trim() !== ""));
  changeProfile(filled);
}

export function clearProfile() {
  store.clear();
}

export function sameAsProfile(profile: Profile, found: Partial<Profile>) {
  return Object.entries(found).every(([field, value]) => (value ?? "").trim() === profile[field as keyof Profile].trim());
}

export function adds(profile: Profile, found: Partial<Profile>) {
  return Object.entries(found).some(([field, value]) => {
    const text = (value ?? "").trim();
    return text !== "" && text !== profile[field as keyof Profile].trim();
  });
}
