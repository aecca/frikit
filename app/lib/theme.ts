export type ColorScheme = "light" | "dark";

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
    return parseStoredScheme(localStorage.getItem(themeStorageKey));
  } catch {
    return null;
  }
}

function currentOverride(): ColorScheme | null {
  const stored = readStoredScheme();
  if (stored) return stored;
  if (typeof document === "undefined") return null;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  return parseStoredScheme(meta?.content);
}

export function applyColorScheme(scheme: ColorScheme | null) {
  if (typeof document === "undefined") return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) meta.content = scheme ?? "light dark";
}

export function toggleColorScheme() {
  if (typeof window === "undefined") return;
  const system: ColorScheme = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const next = nextScheme(currentOverride(), system);
  try {
    if (next) localStorage.setItem(themeStorageKey, next);
    else localStorage.removeItem(themeStorageKey);
  } catch {
    // Storage can be blocked in strict privacy modes; still update the active page.
  }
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
