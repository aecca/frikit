import { useSyncExternalStore } from "react";

export const sharedKey = "frikit:shared";
const ownKeys = ["color-scheme"];
const listeners = new Set<() => void>();

export const keptScript = `(function(){try{if(localStorage.getItem(${JSON.stringify(sharedKey)})==="on")return sessionStorage}catch(e){}return localStorage})()`;

export function sharedDevice() {
  try {
    return localStorage.getItem(sharedKey) === "on";
  } catch {
    return false;
  }
}

export function kept(): Storage {
  return sharedDevice() ? sessionStorage : localStorage;
}

export function isOurKey(key: string) {
  return (key.startsWith("frikit:") && key !== sharedKey) || ownKeys.includes(key);
}

export function ourKeys(storage: Storage) {
  const keys: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key !== null && isOurKey(key)) keys.push(key);
  }
  return keys;
}

function move(from: Storage, to: Storage) {
  const keys = ourKeys(from);
  for (const key of keys) {
    const value = from.getItem(key);
    if (value !== null) to.setItem(key, value);
  }
  for (const key of keys) from.removeItem(key);
}

function notify() {
  for (const listener of listeners) listener();
}

export function shareDevice(on: boolean) {
  if (on === sharedDevice()) return true;
  try {
    if (on) {
      move(localStorage, sessionStorage);
      localStorage.setItem(sharedKey, "on");
    } else {
      localStorage.removeItem(sharedKey);
      move(sessionStorage, localStorage);
    }
    return true;
  } catch {
    return false;
  } finally {
    notify();
  }
}

export function forgetOurKeys() {
  for (const storage of [() => localStorage, () => sessionStorage]) {
    try {
      const place = storage();
      for (const key of ourKeys(place)) place.removeItem(key);
    } catch {
      continue;
    }
  }
}

function subscribe(listener: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key === sharedKey || event.key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", sync);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", sync);
  };
}

export function useSharedDevice() {
  return useSyncExternalStore(subscribe, sharedDevice, () => false);
}
