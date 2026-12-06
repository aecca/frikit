import { ArrowDownIcon, ArrowUpIcon, DownloadIcon, FileTextIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { saveBlob } from "~/lib/download";
import { formatBytes, moveItem } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { loadPdf, pdfBlob, problemOf } from "~/lib/pdf-edit";
import { type PdfProblem, pdfProblems } from "~/lib/pdf-problems";
import { mergePdfs } from "./logic";

type Item = { id: string; file: File; bytes?: Uint8Array; pages?: number; problem?: PdfProblem };
type ReadyItem = Item & { bytes: Uint8Array; pages: number };

const texts = {
  es: {
    summary: (files: number, pages: number) =>
      `${files} ${files === 1 ? "archivo" : "archivos"} · ${pages} ${pages === 1 ? "página" : "páginas"}`,
    pages: (pages: number) => (pages === 1 ? "1 página" : `${pages} páginas`),
    reading: "Leyendo…",
    up: "Subir",
    down: "Bajar",
    remove: "Quitar",
    merge: "Unir y descargar",
    needTwo: "Agrega al menos dos PDF.",
    done: (pages: number, size: string) => `Listo: ${pages} páginas, ${size}.`,
    filename: "pdf-unido.pdf",
  },
  pt: {
    summary: (files: number, pages: number) =>
      `${files} ${files === 1 ? "arquivo" : "arquivos"} · ${pages} ${pages === 1 ? "página" : "páginas"}`,
    pages: (pages: number) => (pages === 1 ? "1 página" : `${pages} páginas`),
    reading: "Lendo…",
    up: "Subir",
    down: "Descer",
    remove: "Remover",
    merge: "Juntar e baixar",
    needTwo: "Adicione pelo menos dois PDFs.",
    done: (pages: number, size: string) => `Pronto: ${pages} páginas, ${size}.`,
    filename: "pdf-juntado.pdf",
  },
  en: {
    summary: (files: number, pages: number) =>
      `${files} ${files === 1 ? "file" : "files"} · ${pages} ${pages === 1 ? "page" : "pages"}`,
    pages: (pages: number) => (pages === 1 ? "1 page" : `${pages} pages`),
    reading: "Reading…",
    up: "Move up",
    down: "Move down",
    remove: "Remove",
    merge: "Merge and download",
    needTwo: "Add at least two PDFs.",
    done: (pages: number, size: string) => `Done: ${pages} pages, ${size}.`,
    filename: "merged.pdf",
  },
};

export default function PdfMerge({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const [items, setItems] = useState<Item[]>([]);
  const [done, setDone] = useState<{ pages: number; size: number; file: File } | null>(null);
  const ready = items.filter((item): item is ReadyItem => item.bytes !== undefined && item.pages !== undefined);
  const totalPages = ready.reduce((sum, item) => sum + item.pages, 0);

  function change(next: Item[]) {
    setItems(next);
    setDone(null);
  }

  function update(id: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function add(files: File[]) {
    setDone(null);
    const added = files.map((file) => ({ id: crypto.randomUUID(), file }));
    setItems((current) => [...current, ...added]);
    await Promise.all(
      added.map(async (item) => {
        const bytes = new Uint8Array(await item.file.arrayBuffer());
        try {
          const document = await loadPdf(bytes);
          update(item.id, { bytes, pages: document.getPageCount() });
        } catch (error) {
          update(item.id, { problem: problemOf(error) });
        }
      }),
    );
  }

  async function merge() {
    const bytes = await mergePdfs(ready.map((item) => item.bytes));
    const file = new File([pdfBlob(bytes)], t.filename, { type: "application/pdf" });
    saveBlob(file, file.name);
    setDone({ pages: totalPages, size: bytes.length, file });
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="pdf" multiple onFiles={add} />;

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted-foreground tabular-nums">{t.summary(items.length, totalPages)}</p>
        <FileDrop lang={lang} kind="pdf" multiple compact onFiles={add} />
      </div>
      <FileList>
        {items.map((item, index) => (
          <FileRow
            key={item.id}
            icon={<FileTextIcon />}
            name={item.file.name}
            meta={
              item.problem ? (
                <span className="text-destructive">{pdfProblems[lang][item.problem]}</span>
              ) : item.pages === undefined ? (
                t.reading
              ) : (
                `${t.pages(item.pages)} · ${formatBytes(item.file.size, locale)}`
              )
            }
          >
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${t.up}: ${item.file.name}`}
              disabled={index === 0}
              onClick={() => change(moveItem(items, index, index - 1))}
            >
              <ArrowUpIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${t.down}: ${item.file.name}`}
              disabled={index === items.length - 1}
              onClick={() => change(moveItem(items, index, index + 1))}
            >
              <ArrowDownIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`${t.remove}: ${item.file.name}`}
              onClick={() => change(items.filter((other) => other.id !== item.id))}
            >
              <XIcon />
            </Button>
          </FileRow>
        ))}
      </FileList>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={ready.length < 2} onClick={merge}>
          <DownloadIcon />
          {t.merge}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {done ? t.done(done.pages, formatBytes(done.size, locale)) : ready.length < 2 ? t.needTwo : null}
        </p>
      </div>
      {done && <ContinueWith files={() => [done.file]} />}
    </div>
  );
}
