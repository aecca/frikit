import { mapLimit } from "~/lib/limit";
import { lockPrefix, storageFolder } from "~/lib/media/protocol";
import type { ToolId } from "~/lib/types";

export const storageParts = ["offline", "models", "files", "draft"] as const;

export type StoragePart = (typeof storageParts)[number];

export type StorageUse = {
  part: StoragePart;
  bytes: number;
  items: number;
  tools: ToolId[];
  names: string[];
};

export type StorageSnapshot = {
  usageBytes: number;
  otherBytes: number;
  uses: StorageUse[];
};

const draftDatabase = "frikit:pdf-editor";
const changeListeners = new Set<() => void>();

export function onStorageChange(listener: () => void) {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

export function storageChanged() {
  for (const listener of changeListeners) listener();
}

const draftStore = "drafts";
const modelHints = ["vendor", "model", "onnx", "transformers", "whisper"];

const modelTools: [prefix: string, tool: ToolId][] = [
  ["isnet-", "remove-background"],
  ["whisper-", "audio-transcribe"],
  ["ppocr-", "image-to-text"],
  ["swin2sr-", "image-upscale"],
];

export function partOfCache(name: string): StoragePart {
  const lower = name.toLowerCase();
  if (lower === "share") return "files";
  if (modelHints.some((hint) => lower.includes(hint))) return "models";
  return "offline";
}

export function toolOfModel(url: string): ToolId | undefined {
  const path = decodeURIComponent(new URL(url, "https://frikit.app").pathname);
  const name = path.split("/vendor/")[1] ?? "";
  return modelTools.find(([prefix]) => name.startsWith(prefix))?.[1];
}

function emptyUse(part: StoragePart): StorageUse {
  return { part, bytes: 0, items: 0, tools: [], names: [] };
}

export function addUses(uses: readonly StorageUse[]): StorageUse[] {
  return storageParts.map((part) =>
    uses
      .filter((use) => use.part === part)
      .reduce<StorageUse>(
        (total, use) => ({
          part,
          bytes: total.bytes + use.bytes,
          items: total.items + use.items,
          tools: [...new Set([...total.tools, ...use.tools])],
          names: [...total.names, ...use.names],
        }),
        emptyUse(part),
      ),
  );
}

export function sizeOf(value: unknown): number {
  if (ArrayBuffer.isView(value)) return value.byteLength;
  if (value instanceof ArrayBuffer) return value.byteLength;
  if (value instanceof Blob) return value.size;
  if (typeof value === "string") return value.length;
  if (Array.isArray(value)) return value.reduce((total: number, item) => total + sizeOf(item), 0);
  if (value && typeof value === "object") return Object.values(value).reduce((total: number, item) => total + sizeOf(item), 0);
  return 0;
}

async function responseBytes(response: Response | undefined) {
  if (!response) return 0;
  const length = Number(response.headers.get("content-length"));
  if (Number.isFinite(length) && length > 0) return length;
  return (await response.blob()).size;
}

async function cacheUse(name: string): Promise<StorageUse> {
  const cache = await caches.open(name);
  const requests = await cache.keys();
  const sizes = await mapLimit(requests, 8, async (request) => responseBytes(await cache.match(request)));
  const part = partOfCache(name);
  const tools = part === "models" ? requests.map((request) => toolOfModel(request.url)).filter((tool) => tool !== undefined) : [];
  return {
    part,
    bytes: sizes.reduce((total, size) => total + size, 0),
    items: requests.length,
    tools: [...new Set(tools)],
    names: [],
  };
}

async function cacheUses(): Promise<StorageUse[]> {
  if (!("caches" in window)) return [];
  try {
    return await mapLimit(await caches.keys(), 2, cacheUse);
  } catch {
    return [];
  }
}

async function mediaFolder() {
  if (!navigator.storage?.getDirectory) return undefined;
  try {
    return await (await navigator.storage.getDirectory()).getDirectoryHandle(storageFolder);
  } catch {
    return undefined;
  }
}

async function entriesOf(folder: FileSystemDirectoryHandle) {
  const entries: FileSystemHandle[] = [];
  for await (const entry of folder.values()) entries.push(entry);
  return entries;
}

async function folderUse(folder: FileSystemDirectoryHandle): Promise<{ bytes: number; items: number }> {
  const parts = await mapLimit(await entriesOf(folder), 4, async (entry) => {
    if (entry instanceof FileSystemFileHandle) return { bytes: (await entry.getFile()).size, items: 1 };
    if (entry instanceof FileSystemDirectoryHandle) return folderUse(entry);
    return { bytes: 0, items: 0 };
  });
  return parts.reduce((total, part) => ({ bytes: total.bytes + part.bytes, items: total.items + part.items }), { bytes: 0, items: 0 });
}

async function workFilesUse(): Promise<StorageUse> {
  const folder = await mediaFolder();
  if (!folder) return emptyUse("files");
  try {
    return { ...emptyUse("files"), ...(await folderUse(folder)) };
  } catch {
    return emptyUse("files");
  }
}

async function hasDraftDatabase() {
  if (typeof indexedDB === "undefined" || typeof indexedDB.databases !== "function") return false;
  try {
    return (await indexedDB.databases()).some((database) => database.name === draftDatabase);
  } catch {
    return false;
  }
}

function readDrafts(): Promise<unknown[]> {
  return new Promise((resolve) => {
    const request = indexedDB.open(draftDatabase);
    request.onerror = () => resolve([]);
    request.onsuccess = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(draftStore)) {
        database.close();
        resolve([]);
        return;
      }
      const all = database.transaction(draftStore, "readonly").objectStore(draftStore).getAll();
      all.onsuccess = () => {
        database.close();
        resolve(all.result);
      };
      all.onerror = () => {
        database.close();
        resolve([]);
      };
    };
  });
}

function draftName(record: unknown) {
  if (!record || typeof record !== "object" || !("fileName" in record)) return undefined;
  return typeof record.fileName === "string" ? record.fileName : undefined;
}

export async function draftUse(): Promise<StorageUse> {
  if (!(await hasDraftDatabase())) return emptyUse("draft");
  const drafts = await readDrafts();
  return {
    ...emptyUse("draft"),
    bytes: drafts.reduce((total: number, record) => total + sizeOf(record), 0),
    items: drafts.length,
    names: drafts.map(draftName).filter((name) => name !== undefined),
  };
}

async function usage() {
  try {
    return (await navigator.storage?.estimate?.())?.usage ?? 0;
  } catch {
    return 0;
  }
}

const minOtherBytes = 256 * 1024;

export function shownOtherBytes(snapshot: StorageSnapshot) {
  return snapshot.otherBytes >= Math.max(minOtherBytes, snapshot.usageBytes * 0.01) ? snapshot.otherBytes : 0;
}

export function shownBytes(snapshot: StorageSnapshot) {
  return snapshot.uses.reduce((sum, use) => sum + use.bytes, 0) + shownOtherBytes(snapshot);
}

export async function inspectLocalStorage(): Promise<StorageSnapshot | null> {
  if (typeof window === "undefined") return null;
  const [total, cached, files, draft] = await Promise.all([usage(), cacheUses(), workFilesUse(), draftUse()]);
  const uses = addUses([...cached, files, draft]);
  const known = uses.reduce((sum, use) => sum + use.bytes, 0);
  const usageBytes = Math.max(total, known);
  return { usageBytes, otherBytes: usageBytes - known, uses };
}

async function clearCaches() {
  if (!("caches" in window)) return;
  try {
    const names = await caches.keys();
    await Promise.all(names.map((name) => caches.delete(name)));
  } catch {
    return;
  }
}

async function heldLocks() {
  try {
    const { held = [] } = (await navigator.locks?.query()) ?? {};
    return new Set(held.map((lock) => lock.name));
  } catch {
    return new Set<string | undefined>();
  }
}

async function clearWorkFiles() {
  const folder = await mediaFolder();
  if (!folder) return;
  const held = await heldLocks();
  const stale: string[] = [];
  for await (const name of folder.keys()) {
    if (!held.has(lockPrefix + name)) stale.push(name);
  }
  await Promise.all(stale.map((name) => folder.removeEntry(name, { recursive: true }).catch(() => undefined)));
}

export function deleteDrafts() {
  if (typeof indexedDB === "undefined") return Promise.resolve();
  return new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(draftDatabase);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}

export async function clearLocalStorage() {
  if (typeof window === "undefined") return;
  await Promise.all([clearCaches(), clearWorkFiles(), deleteDrafts()]);
  storageChanged();
}
