import { DownloadIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { Button } from "~/components/ui/button";
import { CodecError } from "~/lib/codecs/client";
import { thumbnail, usePreviews } from "~/lib/codecs/thumbnail";
import { formatLabel } from "~/lib/codecs/types";
import { saveBlob, saveFiles } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { toJpg } from "./logic";

type Problem = "unreadable" | "failed";
type Converted = { blob: Blob; name: string; kept: boolean };
type Item = { id: string; file: File; preview?: string; converted?: Converted; problem?: Problem };
type Done = Item & { converted: Converted };

const texts = {
  es: {
    working: "Convirtiendo…",
    already: "Ya estaba en JPG",
    unreadable: "No se pudo abrir esta imagen.",
    failed: "No se pudo convertir esta imagen.",
    download: "Descargar",
    downloadAll: "Descargar todo",
    remove: "Quitar",
    ready: (count: number) => (count === 1 ? "Tu foto ya está en JPG." : `Tus ${count} fotos ya están en JPG.`),
    zipName: "fotos-jpg.zip",
  },
  pt: {
    working: "Convertendo…",
    already: "Já estava em JPG",
    unreadable: "Não foi possível abrir esta imagem.",
    failed: "Não foi possível converter esta imagem.",
    download: "Baixar",
    downloadAll: "Baixar tudo",
    remove: "Remover",
    ready: (count: number) => (count === 1 ? "Sua foto já está em JPG." : `Suas ${count} fotos já estão em JPG.`),
    zipName: "fotos-jpg.zip",
  },
  en: {
    working: "Converting…",
    already: "Already JPG",
    unreadable: "This image could not be opened.",
    failed: "This image could not be converted.",
    download: "Download",
    downloadAll: "Download all",
    remove: "Remove",
    ready: (count: number) => (count === 1 ? "Your photo is now a JPG." : `Your ${count} photos are now JPGs.`),
    zipName: "jpg-photos.zip",
  },
};

export default function HeicToJpg({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const [items, setItems] = useState<Item[]>([]);
  const latest = useRef(items);
  const previews = usePreviews();

  useEffect(() => {
    latest.current = items;
  }, [items]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      for (const item of latest.current) {
        if (controller.signal.aborted) return;
        if (item.problem || item.converted) continue;
        try {
          const converted = await toJpg(item.file, controller.signal);
          if (controller.signal.aborted) return;
          update(item.id, { converted, preview: item.preview ?? previews.track(converted.blob) });
        } catch (error) {
          if (controller.signal.aborted) return;
          update(item.id, { problem: error instanceof CodecError && error.problem === "unreadable" ? "unreadable" : "failed" });
        }
      }
    }, 100);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [items.length]);

  function update(itemId: string, patch: Partial<Item>) {
    setItems((current) => current.map((item) => (item.id === itemId ? { ...item, ...patch } : item)));
  }

  function add(files: File[]) {
    const added = files.map((file) => ({ id: crypto.randomUUID(), file, preview: previews.direct(file) }));
    setItems((current) => [...current, ...added]);
  }

  function remove(item: Item) {
    previews.release(item.preview);
    setItems((current) => current.filter((other) => other.id !== item.id));
  }

  const done = items.filter((item): item is Done => item.converted !== undefined);
  const busy = items.some((item) => !item.problem && !item.converted);

  function meta(item: Item) {
    if (item.problem) return <span className="text-destructive">{t[item.problem]}</span>;
    if (!item.converted) return t.working;
    const from = formatBytes(item.file.size, locale);
    if (item.converted.kept) return `${t.already} · ${from}`;
    return `${formatLabel(item.file)} → JPG · ${from} → ${formatBytes(item.converted.blob.size, locale)}`;
  }

  function downloadAll() {
    return saveFiles(done.map((item) => item.converted), t.zipName);
  }

  if (items.length === 0) return <FileDrop lang={lang} kind="image" multiple onFiles={add} />;

  return (
    <div className="grid gap-6">
      <div className="flex justify-end">
        <FileDrop lang={lang} kind="image" multiple compact onFiles={add} />
      </div>
      <FileList>
        {items.map((item) => {
          const converted = item.converted;
          return (
            <FileRow
              key={item.id}
              {...thumbnail(item.preview, item.problem === "unreadable")}
              name={item.file.name}
              meta={meta(item)}
            >
              {converted && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t.download}: ${item.file.name}`}
                  onClick={() => saveBlob(converted.blob, converted.name)}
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
        <Button size="lg" disabled={busy || done.length === 0} onClick={downloadAll}>
          <DownloadIcon />
          {done.length > 1 ? t.downloadAll : t.download}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {!busy && done.length > 0 ? t.ready(done.length) : null}
        </p>
      </div>
      {!busy && done.length > 0 && (
        <ContinueWith
          files={() => done.map(({ converted }) => new File([converted.blob], converted.name, { type: "image/jpeg" }))}
        />
      )}
    </div>
  );
}
