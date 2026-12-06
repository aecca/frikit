import { zipFiles } from "./files";

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function saveFiles(files: { name: string; blob: Blob }[], zipName: string) {
  if (files.length === 1) {
    saveBlob(files[0].blob, files[0].name);
    return;
  }
  const entries = await Promise.all(files.map(async ({ name, blob }) => ({ name, data: new Uint8Array(await blob.arrayBuffer()) })));
  saveBlob(zipFiles(entries), zipName);
}
