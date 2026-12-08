import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backupName, backupOf, forgetSaved, restoreBackup, savedUses, writtenIds } from "./saved";
import { recordOf, remembering, setRemembering, storedValue, textOf } from "./stored";

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
    items,
  };
}

const cv = JSON.stringify({ name: "Ana Pérez" });
const issuer = JSON.stringify({ issuer: { name: "Taller Ana" } });
const logo = JSON.stringify("data:image/png;base64,AAAA");
const shelf = JSON.stringify({ recent: [], starred: ["pdf-merge"] });

describe("saved data", () => {
  let storage: ReturnType<typeof memoryStorage>;

  beforeEach(() => {
    storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("lists what is kept, with the favorites last", async () => {
    storage.items.set("frikit:shelf", shelf);
    storage.items.set("frikit:cv-builder", cv);
    storage.items.set("frikit:invoice-generator", issuer);
    storage.items.set("frikit:invoice-generator:logo", logo);
    storage.items.set("frikit:theme", JSON.stringify("dark"));
    expect(await savedUses()).toEqual([
      { id: "cv-builder", bytes: new TextEncoder().encode(cv).length },
      { id: "invoice-generator", bytes: issuer.length + logo.length },
      { id: "shelf", bytes: shelf.length },
    ]);
  });

  it("moves everything kept to another browser with a backup", () => {
    storage.items.set("frikit:cv-builder", cv);
    storage.items.set("frikit:invoice-generator", issuer);
    storage.items.set("frikit:shelf", shelf);
    storage.items.set("frikit:feedback:pdf-merge", "yes");
    const backup = backupOf();
    expect(Object.keys(recordOf(recordOf(JSON.parse(backup)).saved))).toEqual(["frikit:cv-builder", "frikit:invoice-generator", "frikit:shelf"]);

    const other = memoryStorage();
    vi.stubGlobal("localStorage", other);
    expect(restoreBackup(backup)).toEqual({ ok: true, ids: ["cv-builder", "invoice-generator", "shelf"] });
    expect(other.items.get("frikit:cv-builder")).toBe(cv);
    expect(other.items.get("frikit:shelf")).toBe(shelf);
  });

  it("replaces a whole tool when restoring it", () => {
    storage.items.set("frikit:invoice-generator", JSON.stringify({ issuer: { name: "Otro" } }));
    storage.items.set("frikit:invoice-generator:logo", logo);
    storage.items.set("frikit:cv-builder", cv);
    const backup = JSON.stringify({ frikit: 1, saved: { "frikit:invoice-generator": issuer } });
    expect(restoreBackup(backup)).toEqual({ ok: true, ids: ["invoice-generator"] });
    expect(storage.items.get("frikit:invoice-generator")).toBe(issuer);
    expect(storage.items.has("frikit:invoice-generator:logo")).toBe(false);
    expect(storage.items.get("frikit:cv-builder")).toBe(cv);
  });

  it("refuses files that are not a frikit backup", () => {
    for (const text of ["hola", "{}", JSON.stringify({ frikit: 2, saved: { "frikit:cv-builder": cv } }), JSON.stringify({ frikit: 1, saved: { "frikit:other": cv } }), JSON.stringify({ frikit: 1, saved: { "frikit:cv-builder": "{roto" } })]) {
      expect(restoreBackup(text)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(storage.items.size).toBe(0);
  });

  it("puts things back when the browser runs out of space", () => {
    storage.items.set("frikit:invoice-generator", issuer);
    vi.stubGlobal("localStorage", {
      ...storage,
      setItem: (key: string, value: string) => {
        if (key.endsWith(":logo")) throw new Error("QuotaExceededError");
        storage.items.set(key, value);
      },
    });
    const backup = JSON.stringify({ frikit: 1, saved: { "frikit:invoice-generator": JSON.stringify({ issuer: {} }), "frikit:invoice-generator:logo": logo } });
    expect(restoreBackup(backup)).toEqual({ ok: false, reason: "full" });
    expect(storage.items.get("frikit:invoice-generator")).toBe(issuer);
  });

  it("forgets one tool and the open copy reads it again", async () => {
    storage.items.set("frikit:cv-builder", cv);
    storage.items.set("frikit:shelf", shelf);
    const draft = storedValue("frikit:cv-builder", (raw) => textOf(recordOf(raw).name), "");
    expect(draft.get()).toBe("Ana Pérez");
    await forgetSaved(["cv-builder"]);
    expect(draft.get()).toBe("");
    expect(storage.items.has("frikit:cv-builder")).toBe(false);
    expect(storage.items.get("frikit:shelf")).toBe(shelf);
  });

  it("stops saving what you type while remembering is off", () => {
    const draft = storedValue("frikit:diagram-editor", (raw) => textOf(raw), "");
    setRemembering(false);
    expect(remembering()).toBe(false);
    draft.set("graph TD");
    expect(draft.get()).toBe("graph TD");
    expect(storage.items.has("frikit:diagram-editor")).toBe(false);
    setRemembering(true);
    draft.set("graph LR");
    expect(storage.items.get("frikit:diagram-editor")).toBe(JSON.stringify("graph LR"));
    expect(storage.items.has("frikit:remember")).toBe(false);
  });

  it("keeps the email signature, the sorting rules and the PDF signature with the rest", async () => {
    const card = JSON.stringify({ fullName: "Ana Pérez" });
    const rules = JSON.stringify([{ id: "r1", category: "Transporte", patterns: "taxi" }]);
    const signature = JSON.stringify({ kind: "draw", strokes: [[{ x: 0.1, y: 0.1 }]] });
    storage.items.set("frikit:shelf", shelf);
    storage.items.set("frikit:pdf-sign", signature);
    storage.items.set("frikit:data-classifier", rules);
    storage.items.set("frikit:email-signature", card);
    expect((await savedUses()).map((use) => use.id)).toEqual(["email-signature", "data-classifier", "pdf-sign", "shelf"]);
    const backup = backupOf();
    expect(Object.keys(recordOf(recordOf(JSON.parse(backup)).saved))).toEqual(["frikit:email-signature", "frikit:data-classifier", "frikit:pdf-sign", "frikit:shelf"]);

    await forgetSaved(writtenIds);
    expect([...storage.items.keys()]).toEqual(["frikit:shelf"]);
    expect(restoreBackup(backup)).toEqual({ ok: true, ids: ["email-signature", "data-classifier", "pdf-sign", "shelf"] });
    expect(storage.items.get("frikit:pdf-sign")).toBe(signature);
  });

  it("names the backup with the local date", () => {
    expect(backupName("frikit-respaldo", new Date(2026, 11, 7, 23, 30))).toBe("frikit-respaldo-2026-12-07.json");
  });
});
