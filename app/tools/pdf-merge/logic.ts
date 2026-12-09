import { mapLimit } from "~/lib/limit";
import { copyPagesWithLinks, loadPdf, newPdf } from "~/lib/pdf-edit";

export async function mergePdfs(sources: Uint8Array[], onProgress: (value: number) => Promise<void> | void = () => {}) {
  const merged = await newPdf();
  const steps = sources.length + 1;
  await mapLimit(sources, 1, async (source, index) => {
    const document = await loadPdf(source);
    const pages = await copyPagesWithLinks(merged, document, document.getPageIndices());
    for (const page of pages) merged.addPage(page);
    await onProgress((index + 1) / steps);
  });
  const saved = await merged.save();
  await onProgress(1);
  return saved;
}
