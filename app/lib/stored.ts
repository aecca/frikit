import { useSyncExternalStore } from "react";

export type Stored<Value> = {
  use: () => Value;
  get: () => Value;
  set: (value: Value) => void;
  update: (change: (value: Value) => Value) => void;
  clear: () => void;
};

const rememberKey = "frikit:remember";
const rememberListeners = new Set<() => void>();
const reloads = new Map<string, () => void>();

export function remembering() {
  try {
    return localStorage.getItem(rememberKey) !== "off";
  } catch {
    return true;
  }
}

export function setRemembering(next: boolean) {
  try {
    if (next) localStorage.removeItem(rememberKey);
    else localStorage.setItem(rememberKey, "off");
  } catch {}
  for (const listener of rememberListeners) listener();
}

function subscribeRemembering(listener: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key === rememberKey || event.key === null) listener();
  };
  rememberListeners.add(listener);
  window.addEventListener("storage", sync);
  return () => {
    rememberListeners.delete(listener);
    window.removeEventListener("storage", sync);
  };
}

export function useRemembering() {
  return useSyncExternalStore(subscribeRemembering, remembering, () => true);
}

export function reloadStored(key: string) {
  reloads.get(key)?.();
}

export function storedValue<Value>(key: string, read: (raw: unknown) => Value, empty: Value): Stored<Value> {
  const listeners = new Set<() => void>();
  let loaded = false;
  let value = empty;

  function parse(raw: string | null) {
    if (raw === null) return empty;
    try {
      return read(JSON.parse(raw));
    } catch {
      return empty;
    }
  }

  function get() {
    if (!loaded) {
      loaded = true;
      try {
        value = parse(localStorage.getItem(key));
      } catch {
        value = empty;
      }
    }
    return value;
  }

  function emit() {
    for (const listener of listeners) listener();
  }

  function set(next: Value) {
    value = next;
    loaded = true;
    if (remembering()) {
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
    }
    emit();
  }

  function clear() {
    value = empty;
    loaded = true;
    try {
      localStorage.removeItem(key);
    } catch {}
    emit();
  }

  function sync(event: StorageEvent) {
    if (event.key !== key && event.key !== null) return;
    value = parse(event.key === null ? null : event.newValue);
    loaded = true;
    emit();
  }

  function subscribe(listener: () => void) {
    if (listeners.size === 0) window.addEventListener("storage", sync);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) window.removeEventListener("storage", sync);
    };
  }

  reloads.set(key, () => {
    loaded = false;
    emit();
  });

  return {
    use: () => useSyncExternalStore(subscribe, get, () => empty),
    get,
    set,
    update: (change) => set(change(get())),
    clear,
  };
}

export function textOf(value: unknown, longest = 4000) {
  return typeof value === "string" ? value.slice(0, longest) : "";
}

export function recordOf(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
