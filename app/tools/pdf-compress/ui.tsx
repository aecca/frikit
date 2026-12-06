import { DownloadIcon, FileTextIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { faultOf } from "~/lib/mupdf/client";
import { PdfEngineStatus, usePdfEngine } from "~/lib/mupdf/engine";
import type { CompressLevel, PdfFault } from "~/lib/mupdf/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob } from "~/lib/pdf-edit";
import { zipBlobs } from "~/lib/zip";
import { compressedName, savedPercent, totals } from "./logic";

type Item = {
  id: string;
  file: File;
  results: Partial<Record<CompressLevel, Uint8Array | null>>;
  progress?: number;
  problem?: PdfFault;
};

type Done = Item & { result: Uint8Array | null };

const texts = {
  es: {
    level: "Compresión",
    levels: { recommended: "Recomendada", strong: "Máxima" },
    hints: {
      recommended: "Buena calidad para leer e imprimir.",
      strong: "El menor tamaño; las fotos pierden detalle.",
    },
    waiting: "En espera",
    working: (percent: number) => `Comprimiendo… ${percent} %`,
    kept: (size: string) => `Ya estaba optimizado · ${size}`,
    problems: {
      password: "Tiene contraseña. Quítala primero con «Desbloquear PDF».",
      broken: "No se pudo abrir: el archivo está dañado.",
      failed: "No se pudo comprimir este archivo.",
    },
    download: "Descargar",
    downloadAll: "Descargar todo",
    remove: "Quitar",
    saved: (size: string, percent: number) => `Ahorras ${size} (${percent} %).`,
    nothingSaved: "No se pudo reducir más.",
    zipName: "pdf-comprimidos.zip",
  },
  pt: {
    level: "Compressão",
    levels: { recommended: "Recomendada", strong: "Máxima" },
    hints: {
      recommended: "Boa qualidade para ler e imprimir.",
      strong: "O menor tamanho; as fotos perdem detalhes.",
    },
    waiting: "Na fila",
    working: (percent: number) => `Comprimindo… ${percent}%`,
    kept: (size: string) => `Já estava otimizado · ${size}`,
    problems: {
      password: "Tem senha. Remova-a antes com “Desbloquear PDF”.",
      broken: "Não foi possível abrir: o arquivo está danificado.",
      failed: "Não foi possível comprimir este arquivo.",
    },
    download: "Baixar",
    downloadAll: "Baixar tudo",
    remove: "Remover",
    saved: (size: string, percent: number) => `Você economiza ${size} (${percent}%).`,
    nothingSaved: "Não foi possível reduzir mais.",
    zipName: "pdfs-comprimidos.zip",
  },
  en: {
    level: "Compression",
    levels: { recommended: "Recommended", strong: "Maximum" },
    hints: {
      recommended: "Good quality for reading and printing.",
      strong: "The smallest size; photos lose detail.",
    },
    waiting: "Waiting",
    working: (percent: number) => `Compressing… ${percent}%`,
    kept: (size: string) => `Already optimized · ${size}`,
    problems: {
      password: "It has a password. Remove it first with “Unlock PDF”.",
      broken: "It could not be opened: the file is damaged.",
      failed: "This file could not be compressed.",
    },
    download: "Download",
    downloadAll: "Download all",
    remove: "Remove",
    saved: (size: string, percent: number) => `You save ${size} (${percent}%).`,
    nothingSaved: "It could not be made any smaller.",
    zipName: "compressed-pdfs.zip",
  },
} satisfies Record<Lang, unknown>;

function problemText(lang: Lang, fault: PdfFault) {
  const problems = texts[lang].problems;
  return fault === "wrong-password" ? problems.password : problems[fault];
}

export default function PdfCompress({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [level, setLevel] = useState<CompressLevel>("recommended");
  const latest = useRef({ items, level });
  const running = useRef(false);
  const engine = usePdfEngine(items.length > 0);
  const ready = engine.model.state === "ready";
  const pending = items.filter((item) => !item.problem && !(level in item.results)).length;

  useEffect(() => {
    latest.current = { items, level };
  }, [items, level]);

  useEffect(() => {
    if (ready && pending > 0) void work();
  }, [ready, pending, level]);

  function update(itemId: string, patch: (item: Item) => Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch(item) } : item)));
  }

  async function work() {
    if (running.current) return;
    running.current = true;
    const started = new Set<string>();
    try {
      for (;;) {
        const pdf = engine.engine.current;
        const { items: current, level: wanted } = latest.current;
        const next = current.find((item) => !item.problem && !(wanted in item.results) && !started.has(`${item.id}:${wanted}`));
        if (!pdf || !next) return;
        started.add(`${next.id}:${wanted}`);
        update(next.id, () => ({ progress: 0 }));
        try {
          const result = await pdf.compress(next.file, wanted, (value) => update(next.id, () => ({ progress: value })));
          update(next.id, (item) => ({ progress: undefined, results: { ...item.results, [wanted]: result } }));
        } catch (error) {
          update(next.id, () => ({ progress: undefined, problem: faultOf(error) }));
        }
      }
    } finally {
      running.current = false;
    }
  }

  function add(files: File[]) {
    setItems((current) => [...current, ...files.map((file) => ({ id: crypto.randomUUID(), file, results: {} }))]);
  }

  function remove(item: Item) {
    setItems((current) => current.filter((other) => other.id !== item.id));
  }

  const done: Done[] = items.flatMap((item) => (!item.problem && level in item.results ? [{ ...item, result: item.results[level] ?? null }] : []));
  const busy = pending > 0;
  const compressed = done.filter((item): item is Done & { result: Uint8Array } => item.result !== null);
  const sum = totals(done.map((item) => ({ before: item.file.size, after: item.result?.length ?? null })));

  function outputFile(item: Done) {
    return item.result ? new File([pdfBlob(item.result)], compressedName(item.file.name, lang), { type: "application/pdf" }) : item.file;
  }

  async function downloadAll() {
    if (compressed.length === 1) {
      saveBlob(pdfBlob(compressed[0].result), compressedName(compressed[0].file.name, lang));
      return;
    }
    const files = compressed.map((item) => ({ name: compressedName(item.file.name, lang), blob: pdfBlob(item.result) }));
    saveBlob(await zipBlobs(files), t.zipName);
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="pdf" multiple onFiles={add} />;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid gap-2">
          <span id={`${id}-level`} className="text-sm font-medium">
            {t.level}
          </span>
          <SegmentedControl
            aria-labelledby={`${id}-level`}
            aria-describedby={`${id}-hint`}
            value={level}
            onValueChange={setLevel}
            options={[
              { value: "recommended", label: t.levels.recommended },
              { value: "strong", label: t.levels.strong },
            ]}
          />
        </div>
        <p id={`${id}-hint`} className="pb-2 text-sm text-muted-foreground">
          {t.hints[level]}
        </p>
        <div className="ml-auto">
          <FileDrop lang={lang} kind="pdf" multiple compact onFiles={add} />
        </div>
      </div>
      <PdfEngineStatus lang={lang} engine={engine} />
      <FileList>
        {items.map((item) => {
          const result = item.results[level];
          return (
            <FileRow
              key={item.id}
              icon={<FileTextIcon />}
              name={item.file.name}
              meta={
                item.problem ? (
                  <span className="text-destructive">{problemText(lang, item.problem)}</span>
                ) : item.progress !== undefined ? (
                  t.working(Math.round(item.progress * 100))
                ) : result === undefined ? (
                  t.waiting
                ) : result === null ? (
                  t.kept(formatBytes(item.file.size, locale))
                ) : (
                  `${formatBytes(item.file.size, locale)} → ${formatBytes(result.length, locale)} · −${savedPercent(item.file.size, result.length)}${lang === "es" ? " %" : "%"}`
                )
              }
            >
              {result && !item.problem && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t.download}: ${item.file.name}`}
                  onClick={() => saveBlob(pdfBlob(result), compressedName(item.file.name, lang))}
                >
                  <DownloadIcon />
                </Button>
              )}
              <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${item.file.name}`} onClick={() => remove(item)}>
                <XIcon />
              </Button>
            </FileRow>
          );
        })}
      </FileList>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={busy || compressed.length === 0} onClick={downloadAll}>
          <DownloadIcon />
          {compressed.length > 1 ? t.downloadAll : t.download}
        </Button>
        {!busy && done.length > 0 && (
          <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
            {sum.after < sum.before
              ? t.saved(formatBytes(sum.before - sum.after, locale), savedPercent(sum.before, sum.after))
              : t.nothingSaved}
          </p>
        )}
      </div>
      {!busy && compressed.length > 0 && <ContinueWith files={() => done.map(outputFile)} />}
    </div>
  );
}
