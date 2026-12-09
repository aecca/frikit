import { sharedDevice } from "~/lib/place";
import { remembering } from "~/lib/stored";
import type { Annotation, PageItem, PdfMeta } from "./logic";

export type SavedDraft = {
  savedAt: number;
  fileName: string;
  baseBytes: Uint8Array;
  extraSources: Uint8Array[];
  pages: PageItem[];
  annotations: Annotation[];
  meta: PdfMeta;
};

const dbName = "frikit:pdf-editor";
const storeName = "drafts";
const draftKey = "latest";
export const maxDraftBytes = 24 * 1024 * 1024;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
  });
}

const textDefaults = { font: "sans", bold: false, italic: false, align: "left" } as const;
const frameDefaults = { fill: null, stroke: 2 } as const;

export function upgraded(annotation: Annotation): Annotation {
  if (annotation.kind === "text") return { ...textDefaults, ...annotation };
  if (annotation.kind === "rect") return { ...frameDefaults, ...annotation };
  return annotation;
}

export function draftByteSize(draft: Pick<SavedDraft, "baseBytes" | "extraSources" | "annotations">): number {
  let total = draft.baseBytes.byteLength;
  for (const extra of draft.extraSources) total += extra.byteLength;
  for (const ann of draft.annotations) {
    if (ann.kind === "image") total += ann.dataUrl.length;
  }
  return total;
}

export async function saveDraft(draft: SavedDraft): Promise<boolean> {
  if (!remembering() || sharedDevice() || draftByteSize(draft) > maxDraftBytes) return false;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).put(draft, draftKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Draft save failed"));
    });
    db.close();
    return true;
  } catch {
    return false;
  }
}

export async function loadDraft(): Promise<SavedDraft | null> {
  try {
    const db = await openDb();
    const record = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const req = tx.objectStore(storeName).get(draftKey);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Draft read failed"));
    });
    db.close();
    if (!record || typeof record !== "object") return null;
    const candidate = record as Partial<SavedDraft>;
    if (!candidate.fileName || !(candidate.baseBytes instanceof Uint8Array) || !Array.isArray(candidate.pages)) return null;
    return {
      savedAt: typeof candidate.savedAt === "number" ? candidate.savedAt : Date.now(),
      fileName: candidate.fileName,
      baseBytes: candidate.baseBytes,
      extraSources: Array.isArray(candidate.extraSources) ? candidate.extraSources : [],
      pages: candidate.pages,
      annotations: Array.isArray(candidate.annotations) ? candidate.annotations.map(upgraded) : [],
      meta: candidate.meta ?? { title: "", author: "", subject: "", keywords: "" },
    };
  } catch {
    return null;
  }
}

export async function clearDraft(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      tx.objectStore(storeName).delete(draftKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Draft delete failed"));
    });
    db.close();
  } catch {
    return;
  }
}
