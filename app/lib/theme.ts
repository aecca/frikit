import { useSyncExternalStore } from "react";
import { kept } from "./place";

export type ColorScheme = "light" | "dark";

export type SchemeChoice = ColorScheme | "auto";

export const themeStorageKey = "color-scheme";

export function parseStoredScheme(value: string | null | undefined): ColorScheme | null {
  return value === "light" || value === "dark" ? value : null;
}

export function nextScheme(stored: ColorScheme | null, system: ColorScheme): ColorScheme | null {
  const rendered = stored ?? system;
  const target: ColorScheme = rendered === "dark" ? "light" : "dark";
  return target === system ? null : target;
}

export function readStoredScheme(): ColorScheme | null {
  try {
    return parseStoredScheme(kept().getItem(themeStorageKey));
  } catch {
    return null;
  }
}

function currentOverride(): ColorScheme | null {
  const stored = readStoredScheme();
  if (stored) return stored;
  if (typeof document === "undefined") return null;
  return parseStoredScheme(schemeMeta()?.content);
}

export function applyColorScheme(scheme: ColorScheme | null) {
  if (typeof document === "undefined") return;
  const meta = schemeMeta();
  if (meta) meta.content = scheme ?? "light dark";
}

function systemScheme(): ColorScheme {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function toggleColorScheme() {
  if (typeof window === "undefined") return;
  setColorScheme(nextScheme(currentOverride(), systemScheme()));
}

export function chooseColorScheme(choice: SchemeChoice) {
  if (typeof window === "undefined") return;
  setColorScheme(choice === "auto" ? null : choice);
}

function setColorScheme(next: ColorScheme | null) {
  try {
    if (next) kept().setItem(themeStorageKey, next);
    else kept().removeItem(themeStorageKey);
  } catch {}
  const root = document.documentElement;
  if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    applyColorScheme(next);
    return;
  }
  root.dataset.theming = "";
  const transition = document.startViewTransition(() => applyColorScheme(next));
  void transition.finished.finally(() => delete root.dataset.theming);
}

export function syncColorSchemeOnStorage() {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== themeStorageKey) return;
    applyColorScheme(parseStoredScheme(event.newValue));
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

function schemeMeta() {
  return document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
}

function subscribeScheme(changed: () => void) {
  const meta = schemeMeta();
  if (!meta) return () => undefined;
  const observer = new MutationObserver(changed);
  observer.observe(meta, { attributes: true, attributeFilter: ["content"] });
  return () => observer.disconnect();
}

function schemeChoice(): SchemeChoice {
  return parseStoredScheme(schemeMeta()?.content) ?? "auto";
}

export function useSchemeChoice() {
  return useSyncExternalStore(subscribeScheme, schemeChoice, () => "auto" as const);
}
