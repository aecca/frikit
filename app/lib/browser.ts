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

const serviceWorkerPatience = 10_000;
let serviceWorkerWait: Promise<void> | undefined;
let serviceWorkerDone = false;

function waitForServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator) || navigator.serviceWorker.controller) return Promise.resolve();
  const container = navigator.serviceWorker;
  return new Promise<void>((resolve) => {
    const timer = setTimeout(finish, serviceWorkerPatience);
    container.addEventListener("controllerchange", finish);
    container.getRegistration().then((registration) => {
      if (registration?.active?.state === "activated" && !registration.installing && !registration.waiting) finish();
    }, finish);
    function finish() {
      clearTimeout(timer);
      container.removeEventListener("controllerchange", finish);
      resolve();
    }
  });
}

export function serviceWorkerSettled() {
  serviceWorkerWait ??= waitForServiceWorker().then(() => {
    serviceWorkerDone = true;
  });
  return serviceWorkerWait;
}

function subscribeToServiceWorker(onChange: () => void) {
  let listening = true;
  void serviceWorkerSettled().then(() => {
    if (listening) onChange();
  });
  return () => {
    listening = false;
  };
}

export function useServiceWorkerSettled() {
  return useSyncExternalStore(subscribeToServiceWorker, () => serviceWorkerDone, () => false);
}
