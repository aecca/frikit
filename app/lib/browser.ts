import { useSyncExternalStore } from "react";

function noChanges() {
  return () => {};
}

function subscribeToLanguages(onChange: () => void) {
  window.addEventListener("languagechange", onChange);
  return () => window.removeEventListener("languagechange", onChange);
}

export function builtDay() {
  const built: string | undefined = import.meta.env.VITE_BUILD_DATE;
  const date = built ? new Date(`${built}T00:00:00Z`) : new Date();
  return Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000);
}

export function useBrowserValue<Value>(read: () => Value, beforeHydration: Value) {
  return useSyncExternalStore(noChanges, read, () => beforeHydration);
}

export function useLanguagesValue<Value>(read: (languages: readonly string[]) => Value, beforeHydration: Value) {
  return useSyncExternalStore(subscribeToLanguages, () => read(navigator.languages), () => beforeHydration);
}
