import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { DownloadIcon, EyeIcon, FileIcon, FileTextIcon, FolderArchiveIcon, ImageIcon, PlusIcon, SearchIcon, XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { FileList, FileRow } from "~/components/file-list";
import { ImageGallery, type GalleryItem } from "~/components/image-gallery";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { Input } from "~/components/ui/input";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace, WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { mapLimit } from "~/lib/limit";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { isZipBytes } from "~/lib/xlsx";
import {
  buildZipArchive,
  entryFileName,
  entryKind,
  entryMime,
  previewText,
  readZipArchive,
  safeEntryPath,
  type ZipEntry,
} from "./logic";

export default function ZipFiles({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["zip-files"].ui;
  const galleryText = messages.components.gallery;
  const locale = useNumberLocale(lang);
  const [archiveName, setArchiveName] = useState(t.defaultName);
  const [entries, setEntries] = useState<ZipEntry[]>([]);
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState(false);
  const [textPreviewId, setTextPreviewId] = useState<string | null>(null);
  const [imagePreviewId, setImagePreviewId] = useState<string | null>(null);

  async function addFiles(files: File[]) {
    if (files.length === 0) return;
    setProblem(false);
    try {
      if (entries.length === 0 && files.length === 1) {
        const first = files[0];
        const bytes = new Uint8Array(await first.arrayBuffer());
        if (/\.zip$/i.test(first.name) || isZipBytes(bytes)) {
          const unpacked = readZipArchive(bytes);
          if (unpacked.length === 0) {
            setProblem(true);
            return;
          }
          setArchiveName(baseName(first.name) || t.defaultName);
          setEntries(unpacked);
          return;
        }
      }
      const added: ZipEntry[] = await mapLimit(files, 1, async (file) => {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const path = safeEntryPath(file.name);
        return { id: crypto.randomUUID(), path, data: bytes, kind: entryKind(path) };
      });
      setEntries((current) => [...current, ...added]);
    } catch {
      setProblem(true);
    }
  }

  const receiveHanded = useEffectEvent((files: File[]) => {
    void addFiles(files);
  });

  useEffect(() => {
    const handed = takeAllFiles();
    if (handed.length > 0) receiveHanded(handed);
  }, []);

  function removeEntry(id: string) {
    setEntries((current) => current.filter((entry) => entry.id !== id));
    if (textPreviewId === id) setTextPreviewId(null);
    if (imagePreviewId === id) setImagePreviewId(null);
  }

  function downloadEntry(entry: ZipEntry) {
    saveBlob(new Blob([entry.data.slice()], { type: entryMime(entry.path) }), entryFileName(entry.path));
  }

  function downloadArchive() {
    if (entries.length === 0) return;
    const bytes = buildZipArchive(entries);
    const cleanName = archiveName.trim().replace(/\.zip$/i, "") || t.defaultName;
    saveBlob(new Blob([bytes.slice()], { type: "application/zip" }), `${cleanName}.zip`);
  }

  const needle = query.trim().toLowerCase();
  const visible = useMemo(
    () => (needle ? entries.filter((entry) => entry.path.toLowerCase().includes(needle)) : entries),
    [entries, needle],
  );
  const totalBytes = entries.reduce((sum, entry) => sum + entry.data.length, 0);

  const imageEntries = useMemo(() => entries.filter((entry) => entry.kind === "image"), [entries]);
  const imageIndex = imagePreviewId ? imageEntries.findIndex((entry) => entry.id === imagePreviewId) : -1;
  const activeImage = imageIndex >= 0 ? imageEntries[imageIndex] : undefined;
  const activeImageBlob = useMemo(
    () => (activeImage ? new Blob([activeImage.data.slice()], { type: entryMime(activeImage.path) }) : null),
    [activeImage],
  );
  const activeImageUrl = useObjectUrl(activeImageBlob);

  const galleryItems: GalleryItem[] = imageEntries.map((entry) => ({
    id: entry.id,
    title: entry.path,
    src: entry.id === activeImage?.id ? (activeImageUrl ?? undefined) : undefined,
    meta: formatBytes(entry.data.length, locale),
    onDownload: () => downloadEntry(entry),
  }));

  const textEntry = textPreviewId ? entries.find((entry) => entry.id === textPreviewId) : undefined;
  const textContent = useMemo(() => (textEntry ? previewText(textEntry.data) : null), [textEntry]);

  if (entries.length === 0) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileInput multiple value={[]} onValueChange={addFiles}>
          <FileInputDropzone
            target="document"
            pasteTarget="document"
            className="grid justify-items-center gap-5 rounded-xl border border-dashed border-input bg-card px-6 py-14 text-center transition-colors data-dragging:border-foreground/30 data-dragging:bg-accent"
          >
            <FolderArchiveIcon aria-hidden className="size-8 stroke-[1.5] text-muted-foreground" />
            <div className="grid gap-1">
              <p className="text-[17px] font-medium text-balance">{t.dropTitle}</p>
              <p className="text-sm text-muted-foreground">{t.dropHint}</p>
            </div>
            <FileInputTrigger className={buttonVariants({ size: "lg" })}>{t.choose}</FileInputTrigger>
          </FileInputDropzone>
        </FileInput>
        {problem && (
          <p role="alert" className="text-sm text-destructive">
            {t.unreadable}
          </p>
        )}
      </WorkspaceEmpty>
    );
  }

  return (
    <Workspace>
      <Canvas aria-label={`${archiveName}.zip`}>
        <CanvasBar title={`${archiveName.trim().replace(/\.zip$/i, "") || t.defaultName}.zip`} meta={t.summary(entries.length, formatBytes(totalBytes, locale))}>
          <FileInput multiple value={[]} onValueChange={addFiles}>
            <FileInputTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>
              <PlusIcon />
              {t.addFiles}
            </FileInputTrigger>
          </FileInput>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setEntries([]);
              setQuery("");
              setTextPreviewId(null);
              setImagePreviewId(null);
            }}
          >
            {t.clear}
          </Button>
        </CanvasBar>

        {textEntry && textContent && (
          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center justify-between gap-2 border-b bg-side/50 px-3.5 py-2 text-sm">
              <span className="truncate font-medium">{textEntry.path}</span>
              <div className="flex items-center gap-1">
                <Button variant="ghost" size="icon-sm" aria-label={t.download} onClick={() => downloadEntry(textEntry)}>
                  <DownloadIcon />
                </Button>
                <Button variant="ghost" size="icon-sm" aria-label={t.closePreview} onClick={() => setTextPreviewId(null)}>
                  <XIcon />
                </Button>
              </div>
            </div>
            <pre className="max-h-72 overflow-auto p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
              {textContent.text}
              {textContent.truncated ? `\n\n…` : ""}
            </pre>
          </div>
        )}

        <FileList>
          {visible.map((entry) => {
            const Icon = entry.kind === "image" ? ImageIcon : entry.kind === "text" ? FileTextIcon : FileIcon;
            const canPreview = entry.kind === "image" || entry.kind === "text";
            return (
              <FileRow
                key={entry.id}
                icon={<Icon />}
                name={entry.path}
                meta={formatBytes(entry.data.length, locale)}
              >
                {canPreview && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${entry.kind === "image" ? galleryText.preview : t.preview}: ${entry.path}`}
                    onClick={() => {
                      if (entry.kind === "image") setImagePreviewId(entry.id);
                      else setTextPreviewId(entry.id === textPreviewId ? null : entry.id);
                    }}
                  >
                    <EyeIcon />
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t.download}: ${entry.path}`}
                  onClick={() => downloadEntry(entry)}
                >
                  <DownloadIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`${t.remove}: ${entry.path}`}
                  onClick={() => removeEntry(entry.id)}
                >
                  <XIcon />
                </Button>
              </FileRow>
            );
          })}
        </FileList>

        <ImageGallery
          items={galleryItems}
          index={imageIndex >= 0 ? imageIndex : null}
          onIndexChange={(next) => setImagePreviewId(next === null ? null : (imageEntries[next]?.id ?? null))}
        />
      </Canvas>
      <Panel aria-label={t.archiveName}>
        <PanelGroup label={t.archiveName}>
          <div className="flex items-center gap-2">
            <Input
              aria-label={t.archiveName}
              value={archiveName}
              onChange={(event) => setArchiveName(event.target.value)}
            />
            <span className="text-sm text-muted-foreground">.zip</span>
          </div>
        </PanelGroup>
        {entries.length > 3 && (
          <PanelGroup label={t.filter}>
            <div className="relative">
              <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t.filter}
                aria-label={t.filter}
                className="h-9 pl-9"
              />
            </div>
          </PanelGroup>
        )}
        <PanelResult>
          <p className="text-xs text-muted-foreground tabular-nums">
            {t.summary(entries.length, formatBytes(totalBytes, locale))}
          </p>
          <Button size="lg" className="w-full" onClick={downloadArchive}>
            <DownloadIcon />
            {t.downloadZip}
          </Button>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
