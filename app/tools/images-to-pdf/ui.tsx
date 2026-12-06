import { ArrowDownIcon, ArrowUpIcon, DownloadIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import { saveBlob } from "~/lib/download";
import { formatBytes, moveItem, withExtension } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { pdfBlob } from "~/lib/pdf-edit";
import { imagesToPdf, type PageSize, type PdfImage, prepareImage, shownSize } from "./logic";

type Item = { id: string; file: File; preview?: string; image?: PdfImage; problem?: boolean };
type ReadyItem = Item & { image: PdfImage };

const texts = {
  es: {
    size: "Tamaño de página",
    sizes: { a4: "A4", letter: "Carta", image: "Igual a la foto" },
    margin: "Con margen",
    reading: "Leyendo…",
    unreadable: "No se pudo abrir esta imagen. Quedará fuera del PDF.",
    up: "Subir",
    down: "Bajar",
    remove: "Quitar",
    create: "Crear PDF",
    done: (pages: number, size: string) => `Listo: ${pages === 1 ? "1 página" : `${pages} páginas`}, ${size}.`,
    filename: "imagenes.pdf",
  },
  pt: {
    size: "Tamanho da página",
    sizes: { a4: "A4", letter: "Carta", image: "Igual à foto" },
    margin: "Com margem",
    reading: "Lendo…",
    unreadable: "Não foi possível abrir esta imagem. Ela vai ficar fora do PDF.",
    up: "Subir",
    down: "Descer",
    remove: "Remover",
    create: "Criar PDF",
    done: (pages: number, size: string) => `Pronto: ${pages === 1 ? "1 página" : `${pages} páginas`}, ${size}.`,
    filename: "imagens.pdf",
  },
  en: {
    size: "Page size",
    sizes: { a4: "A4", letter: "Letter", image: "Same as photo" },
    margin: "With margin",
    reading: "Reading…",
    unreadable: "This image could not be opened. It will be left out of the PDF.",
    up: "Move up",
    down: "Move down",
    remove: "Remove",
    create: "Create PDF",
    done: (pages: number, size: string) => `Done: ${pages === 1 ? "1 page" : `${pages} pages`}, ${size}.`,
    filename: "images.pdf",
  },
};

export default function ImagesToPdf({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const id = useId();
  const [items, setItems] = useState<Item[]>([]);
  const [size, setSize] = useState<PageSize>("a4");
  const [margin, setMargin] = useState(true);
  const [done, setDone] = useState<{ pages: number; size: number; file: File } | null>(null);
  const previews = usePreviews();
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function change(next: (current: Item[]) => Item[]) {
    setItems(next);
    setDone(null);
  }

  async function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, preview: previews.direct(file) }));
    change((current) => [...current, ...added]);
    for (const item of added) {
      if (!alive.current) return;
      try {
        const image = await prepareImage(item.file);
        const preview = item.preview ?? previews.track(new Blob([image.bytes], { type: `image/${image.kind}` }));
        update(item.id, { image, preview });
      } catch {
        update(item.id, { problem: true });
      }
    }
  }

  function remove(item: Item) {
    previews.release(item.preview);
    change((current) => current.filter((other) => other.id !== item.id));
  }

  const ready = items.filter((item): item is ReadyItem => item.image !== undefined && !item.problem);
  const pending = items.some((item) => !item.image && !item.problem);

  async function create() {
    const result = await imagesToPdf(ready.map((item) => item.image), size, margin);
    const skipped = new Set(result.skipped.map((index) => ready[index].id));
    if (skipped.size > 0) {
      setItems((current) => current.map((item) => (skipped.has(item.id) ? { ...item, problem: true } : item)));
    }
    if (result.pages === 0) return;
    const included = ready.filter((item) => !skipped.has(item.id));
    const name = included.length === 1 ? withExtension(included[0].file.name, "pdf") : t.filename;
    const file = new File([pdfBlob(result.bytes)], name, { type: "application/pdf" });
    saveBlob(file, name);
    setDone({ pages: result.pages, size: result.bytes.length, file });
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="image" multiple onFiles={add} />;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
        <div className="grid gap-2">
          <span id={`${id}-size`} className="text-sm font-medium">
            {t.size}
          </span>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <SegmentedControl
              aria-labelledby={`${id}-size`}
              value={size}
              onValueChange={(value) => {
                setSize(value);
                setDone(null);
              }}
              options={[
                { value: "a4", label: t.sizes.a4 },
                { value: "letter", label: t.sizes.letter },
                { value: "image", label: t.sizes.image },
              ]}
            />
            {size !== "image" && (
              <Label className="flex w-fit items-center gap-2 font-normal">
                <Checkbox
                  checked={margin}
                  onCheckedChange={(checked) => {
                    setMargin(checked === true);
                    setDone(null);
                  }}
                />
                {t.margin}
              </Label>
            )}
          </div>
        </div>
        <div className="ml-auto">
          <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
        </div>
      </div>
      <FileList>
        {items.map((item, index) => {
          const shown = item.image ? shownSize(item.image) : null;
          return (
            <FileRow
              key={item.id}
              {...thumbnail(item.preview, item.problem)}
              name={item.file.name}
              meta={
                item.problem ? (
                  <span className="text-destructive">{t.unreadable}</span>
                ) : !shown ? (
                  t.reading
                ) : (
                  `${shown.width} × ${shown.height} · ${formatBytes(item.file.size, locale)}`
                )
              }
            >
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`${t.up}: ${item.file.name}`}
                disabled={index === 0}
                onClick={() => change((current) => moveItem(current, index, index - 1))}
              >
                <ArrowUpIcon />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`${t.down}: ${item.file.name}`}
                disabled={index === items.length - 1}
                onClick={() => change((current) => moveItem(current, index, index + 1))}
              >
                <ArrowDownIcon />
              </Button>
              <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${item.file.name}`} onClick={() => remove(item)}>
                <XIcon />
              </Button>
            </FileRow>
          );
        })}
      </FileList>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={pending || ready.length === 0} onClick={create}>
          <DownloadIcon />
          {t.create}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {done ? t.done(done.pages, formatBytes(done.size, locale)) : null}
        </p>
      </div>
      {done && <ContinueWith files={() => [done.file]} />}
    </div>
  );
}
