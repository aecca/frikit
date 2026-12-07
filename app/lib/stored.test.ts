import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { recordOf, storedValue, textOf } from "./stored";

type Note = { title: string };

const readNote = (raw: unknown): Note => ({ title: textOf(recordOf(raw).title) });

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    items,
  };
}

describe("storedValue", () => {
  let storage: ReturnType<typeof memoryStorage>;

  beforeEach(() => {
    storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads what an earlier visit saved and keeps changes", () => {
    storage.items.set("frikit:nota", JSON.stringify({ title: "Hola", extra: 1 }));
    const note = storedValue("frikit:nota", readNote, { title: "" });
    expect(note.get()).toEqual({ title: "Hola" });
    note.update((current) => ({ title: `${current.title} mundo` }));
    expect(JSON.parse(storage.items.get("frikit:nota") ?? "")).toEqual({ title: "Hola mundo" });
  });

  it("falls back to the empty value for broken data and forgets on clear", () => {
    storage.items.set("frikit:nota", "{roto");
    const note = storedValue("frikit:nota", readNote, { title: "" });
    expect(note.get()).toEqual({ title: "" });
    note.set({ title: "Algo" });
    note.clear();
    expect(note.get()).toEqual({ title: "" });
    expect(storage.items.has("frikit:nota")).toBe(false);
  });

  it("keeps working in memory when the browser refuses to save", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => undefined,
    });
    const note = storedValue("frikit:nota", readNote, { title: "" });
    note.set({ title: "Sin espacio" });
    expect(note.get()).toEqual({ title: "Sin espacio" });
  });
});
