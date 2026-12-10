import { forgetOurKeys, kept } from "./place";
import { profileKey } from "./profile";
import { reloadShelf } from "./shelf";
import { clearLocalStorage, deleteDrafts, draftUse, storageChanged } from "./storage";
import { recordOf, reloadStored } from "./stored";

export type SavedId =
  | "profile"
  | "cv-builder"
  | "invoice-generator"
  | "email-signature"
  | "diagram-editor"
  | "data-classifier"
  | "pdf-sign"
  | "pdf-editor"
  | "shelf";

export type SavedUse = { id: SavedId; bytes: number };

export type Restore = { ok: true; ids: SavedId[] } | { ok: false; reason: "invalid" | "full" };

const shelfKey = "frikit:shelf";

const savedKeys: Record<Exclude<SavedId, "pdf-editor">, readonly string[]> = {
  profile: [profileKey],
  "cv-builder": ["frikit:cv-builder"],
  "invoice-generator": ["frikit:invoice-generator", "frikit:invoice-generator:logo", "frikit:invoice-generator:draft"],
  "email-signature": ["frikit:email-signature"],
  "diagram-editor": ["frikit:diagram-editor"],
  "data-classifier": ["frikit:data-classifier"],
  "pdf-sign": ["frikit:pdf-sign"],
  shelf: [shelfKey],
};

const keptIds = ["profile", "cv-builder", "invoice-generator", "email-signature", "diagram-editor", "data-classifier", "pdf-sign", "shelf"] as const;

export const writtenIds: SavedId[] = ["profile", "cv-builder", "invoice-generator", "email-signature", "diagram-editor", "data-classifier", "pdf-sign", "pdf-editor"];

const backupVersion = 1;

export const largestBackup = 16 * 1024 * 1024;

function readKey(key: string) {
  try {
    return kept().getItem(key);
  } catch {
    return null;
  }
}

function reload(key: string) {
  if (key === shelfKey) reloadShelf();
  else reloadStored(key);
}

function keptUses(): SavedUse[] {
  const encoder = new TextEncoder();
  return keptIds.flatMap((id) => {
    const values = savedKeys[id].map(readKey).filter((value) => value !== null);
    return values.length > 0 ? [{ id, bytes: values.reduce((total, value) => total + encoder.encode(value).length, 0) }] : [];
  });
}

export async function savedUses(): Promise<SavedUse[]> {
  const kept = keptUses();
  const draft = await draftUse();
  const pdf: SavedUse[] = draft.items > 0 ? [{ id: "pdf-editor", bytes: draft.bytes }] : [];
  return [...kept.filter((use) => use.id !== "shelf"), ...pdf, ...kept.filter((use) => use.id === "shelf")];
}

export async function forgetSaved(ids: readonly SavedId[]) {
  for (const id of ids) {
    if (id === "pdf-editor") {
      await deleteDrafts();
      storageChanged();
      continue;
    }
    for (const key of savedKeys[id]) {
      try {
        kept().removeItem(key);
      } catch {}
      reload(key);
    }
  }
}

export function backupOf() {
  const saved: Record<string, string> = {};
  for (const id of keptIds) {
    for (const key of savedKeys[id]) {
      const value = readKey(key);
      if (value !== null) saved[key] = value;
    }
  }
  return JSON.stringify({ frikit: backupVersion, saved });
}

export function backupName(base: string, now: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${base}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

function isJson(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

export function restoreBackup(text: string): Restore {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: "invalid" };
  }
  const backup = recordOf(parsed);
  const saved = recordOf(backup.saved);
  if (backup.frikit !== backupVersion) return { ok: false, reason: "invalid" };
  const ids = keptIds.filter((id) => savedKeys[id].some((key) => isJson(saved[key])));
  if (ids.length === 0) return { ok: false, reason: "invalid" };
  const keys = ids.flatMap((id) => savedKeys[id]);
  const previous = new Map(keys.map((key) => [key, readKey(key)]));
  try {
    for (const key of keys) {
      const value = saved[key];
      if (isJson(value)) kept().setItem(key, value);
      else kept().removeItem(key);
    }
  } catch {
    for (const [key, value] of previous) {
      try {
        if (value === null) kept().removeItem(key);
        else kept().setItem(key, value);
      } catch {}
    }
    return { ok: false, reason: "full" };
  } finally {
    for (const key of keys) reload(key);
  }
  return { ok: true, ids };
}

export async function eraseEverything() {
  forgetOurKeys();
  await clearLocalStorage();
}
