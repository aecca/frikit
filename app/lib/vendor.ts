type VendorIndex = { partSize: number; files: Record<string, { size: number; parts: number }> };

export class VendorDownloadError extends Error {
  constructor(path: string, cause?: unknown) {
    super(`Could not download ${path}`, { cause });
    this.name = "VendorDownloadError";
  }
}

let index: Promise<VendorIndex> | undefined;

function vendorIndex() {
  index ??= fetch("/vendor/index.json").then(async (response) => {
    if (!response.ok) throw new VendorDownloadError("/vendor/index.json");
    return (await response.json()) as VendorIndex;
  });
  index.catch(() => {
    index = undefined;
  });
  return index;
}

export function vendorUrl(path: string) {
  return `/vendor/${path.replaceAll("@", "%40")}`;
}

export async function vendorSize(paths: string[]) {
  const { files } = await vendorIndex();
  return paths.reduce((total, path) => total + (files[path]?.size ?? 0), 0);
}

async function readInto(url: string, target: Uint8Array, offset: number, onBytes: (count: number) => void, signal?: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new VendorDownloadError(url);
  const reader = response.body.getReader();
  let position = offset;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return position - offset;
    target.set(value, position);
    position += value.length;
    onBytes(value.length);
  }
}

export async function fetchVendorFiles(
  paths: string[],
  { onProgress, signal }: { onProgress?: (loaded: number, total: number) => void; signal?: AbortSignal } = {},
) {
  const { partSize, files } = await vendorIndex();
  const entries = paths.map((path) => {
    const entry = files[path];
    if (!entry) throw new VendorDownloadError(path);
    return { path, ...entry };
  });
  const total = entries.reduce((sum, entry) => sum + entry.size, 0);
  let loaded = 0;
  const onBytes = (count: number) => {
    loaded += count;
    onProgress?.(loaded, total);
  };
  onProgress?.(0, total);
  return Promise.all(
    entries.map(async (entry) => {
      const data = new Uint8Array(entry.size);
      const url = vendorUrl(entry.path);
      const urls = entry.parts === 1 ? [url] : Array.from({ length: entry.parts }, (_, part) => `${url}.${part}`);
      try {
        const counts = await Promise.all(urls.map((partUrl, part) => readInto(partUrl, data, part * partSize, onBytes, signal)));
        if (counts.reduce((sum, count) => sum + count, 0) !== entry.size) throw new VendorDownloadError(entry.path);
      } catch (error) {
        if (signal?.aborted) throw error;
        throw error instanceof VendorDownloadError ? error : new VendorDownloadError(entry.path, error);
      }
      return data;
    }),
  );
}
