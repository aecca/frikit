import { mapLimit } from "~/lib/limit";

export type CacheGroup = "offlineApp" | "aiModels" | "other";

export type CacheBucket = {
  name: string;
  group: CacheGroup;
  entries: number;
};

export type StorageSnapshot = {
  supported: boolean;
  usageBytes?: number;
  quotaBytes?: number;
  caches: CacheBucket[];
  hasPdfDraft: boolean;
};

export function classifyCacheName(name: string): CacheGroup {
  const lower = name.toLowerCase();
  if (lower.includes("transformer") || lower.includes("model") || lower.includes("onnx") || lower.includes("huggingface") || lower.includes("whisper")) {
    return "aiModels";
  }
  if (lower.startsWith("frikit") || lower.includes("shell") || lower.includes("static") || lower.includes("workbox")) {
    return "offlineApp";
  }
  return "other";
}

async function checkPdfDraftExists(): Promise<boolean> {
  if (typeof indexedDB === "undefined") return false;
  try {
    if (typeof indexedDB.databases === "function") {
      const list = await indexedDB.databases();
      if (!list.some((db) => db.name === "frikit:pdf-editor")) return false;
    }
    return await new Promise<boolean>((resolve) => {
      const req = indexedDB.open("frikit:pdf-editor");
      req.onerror = () => resolve(false);
      req.onsuccess = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("drafts")) {
          db.close();
          resolve(false);
          return;
        }
        const tx = db.transaction("drafts", "readonly");
        const countReq = tx.objectStore("drafts").count();
        countReq.onsuccess = () => {
          db.close();
          resolve(countReq.result > 0);
        };
        countReq.onerror = () => {
          db.close();
          resolve(false);
        };
      };
    });
  } catch {
    return false;
  }
}

export async function inspectLocalStorage(): Promise<StorageSnapshot> {
  if (typeof window === "undefined") {
    return { supported: false, caches: [], hasPdfDraft: false };
  }

  let usageBytes: number | undefined;
  let quotaBytes: number | undefined;
  let supported = false;

  if (navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      usageBytes = typeof est.usage === "number" ? est.usage : undefined;
      quotaBytes = typeof est.quota === "number" ? est.quota : undefined;
      supported = true;
    } catch {
      // Ignore storage estimate restrictions in private browsing.
    }
  }

  const buckets: CacheBucket[] = [];
  if ("caches" in window) {
    supported = true;
    try {
      const names = await caches.keys();
      await mapLimit(names, 1, async (name) => {
        const cache = await caches.open(name);
        const keys = await cache.keys();
        buckets.push({ name, group: classifyCacheName(name), entries: keys.length });
      });
    } catch {
      // Ignore restricted cache API access.
    }
  }

  const hasPdfDraft = await checkPdfDraftExists();
  return { supported, usageBytes, quotaBytes, caches: buckets, hasPdfDraft };
}

export async function clearOfflineCaches(): Promise<void> {
  if (typeof window === "undefined") return;
  if ("caches" in window) {
    try {
      const names = await caches.keys();
      await Promise.all(names.map((name) => caches.delete(name)));
    } catch {
      // Ignore cache deletion errors.
    }
  }
  if (typeof indexedDB !== "undefined") {
    try {
      await new Promise<void>((resolve) => {
        const req = indexedDB.deleteDatabase("frikit:pdf-editor");
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
        req.onblocked = () => resolve();
      });
    } catch {
      // Ignore IndexedDB cleanup errors.
    }
  }
}
