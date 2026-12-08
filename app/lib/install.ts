import { useSyncExternalStore } from "react";

type InstallOffer = Event & { prompt(): Promise<unknown> };

export type InstallState = "unavailable" | "available" | "installed";

let offer: InstallOffer | null = null;
let installed = false;
const listeners = new Set<() => void>();

function changed() {
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    offer = event as InstallOffer;
    changed();
  });
  window.addEventListener("appinstalled", () => {
    offer = null;
    installed = true;
    changed();
  });
}

function runningInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function installState(): InstallState {
  if (installed || runningInstalled()) return "installed";
  return offer ? "available" : "unavailable";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useInstall() {
  return useSyncExternalStore(subscribe, installState, () => "unavailable" as const);
}

export async function install() {
  const current = offer;
  if (!current) return;
  offer = null;
  changed();
  await current.prompt();
}
