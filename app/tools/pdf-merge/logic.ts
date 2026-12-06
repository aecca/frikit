import { copyPagesWithLinks, loadPdf, newPdf } from "~/lib/pdf-edit";

export async function mergePdfs(sources: Uint8Array[]) {
  const merged = await newPdf();
  for (const source of sources) {
    const document = await loadPdf(source);
    const pages = await copyPagesWithLinks(merged, document, document.getPageIndices());
    for (const page of pages) merged.addPage(page);
  }
  return merged.save();
}
