import { useSyncExternalStore } from "react";

export type Stored<Value> = {
  use: () => Value;
  get: () => Value;
  set: (value: Value) => void;
  update: (change: (value: Value) => Value) => void;
  clear: () => void;
};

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
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {}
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
