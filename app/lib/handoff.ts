import { type FileKind, isKind } from "./file-kinds";

let waiting: File[] = [];

export function handOff(files: File[]) {
  waiting = files;
}

function matches(file: File, kinds?: FileKind[]) {
  return !kinds || kinds.some((kind) => isKind(file, kind));
}

export function hasFiles(kinds?: FileKind[]) {
  return waiting.some((file) => matches(file, kinds));
}

export function takeFiles(kinds: FileKind[], multiple: boolean) {
  const matching = waiting.filter((file) => matches(file, kinds));
  waiting = [];
  return multiple ? matching : matching.slice(0, 1);
}

export function takeAllFiles() {
  const files = waiting;
  waiting = [];
  return files;
}

let waitingText = "";

export function handOffText(text: string) {
  waitingText = text;
}

export function takeText() {
  const text = waitingText;
  waitingText = "";
  return text;
}

const shareCache = "share";

export async function takeSharedFiles() {
  if (!("caches" in window)) return [];
  const cache = await caches.open(shareCache);
  const files = await Promise.all(
    (await cache.keys()).map(async (request) => {
      const response = await cache.match(request);
      if (!response) return [];
      const blob = await response.blob();
      return [new File([blob], decodeURIComponent(response.headers.get("X-File-Name") ?? ""), { type: blob.type })];
    }),
  );
  await caches.delete(shareCache);
  return files.flat();
}

type LaunchParams = { files: FileSystemFileHandle[] };

declare global {
  interface Window {
    launchQueue?: { setConsumer(consumer: (params: LaunchParams) => void): void };
  }
}

export function receiveLaunchedFiles(receive: (files: File[]) => void) {
  window.launchQueue?.setConsumer(async ({ files }) => {
    const opened = await Promise.all(files.map((handle) => handle.getFile()));
    if (opened.length > 0) receive(opened);
  });
}
