import { useSyncExternalStore } from "react";

function noChanges() {
  return () => {};
}

function subscribeToLanguages(onChange: () => void) {
  window.addEventListener("languagechange", onChange);
  return () => window.removeEventListener("languagechange", onChange);
}

export function useBrowserValue<Value>(read: () => Value, beforeHydration: Value) {
  return useSyncExternalStore(noChanges, read, () => beforeHydration);
}

export function useLanguagesValue<Value>(read: (languages: readonly string[]) => Value, beforeHydration: Value) {
  return useSyncExternalStore(subscribeToLanguages, () => read(navigator.languages), () => beforeHydration);
}
