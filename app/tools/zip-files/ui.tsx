import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import {
  ChevronRightIcon,
  Code2Icon,
  DownloadIcon,
  EyeIcon,
  FileCodeIcon,
  FileIcon,
  FileTextIcon,
  FolderArchiveIcon,
  FolderIcon,
  FolderOpenIcon,
  ImageIcon,
  Maximize2Icon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { ImageGallery, type GalleryItem } from "~/components/image-gallery";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { WorkspaceEmpty } from "~/components/workspace";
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
  buildZipTree,
  entryCodeLanguage,
  entryFileName,
  entryKind,
  entryMime,
  looksLikeHtml,
  previewText,
  readZipArchive,
  safeEntryPath,
  type ZipEntry,
  type ZipTreeNode,
} from "./logic";

function EntryTypeIcon({ entry }: { entry: ZipEntry }) {
  if (entry.kind === "image") return <ImageIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />;
  if (entry.kind === "text") {
    const lang = entryCodeLanguage(entry.path);
    if (lang !== "plain") return <FileCodeIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />;
    return <FileTextIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />;
  }
  return <FileIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />;
}

function flattenVisibleFiles(nodes: ZipTreeNode[], collapsed: Set<string>): ZipEntry[] {
  const out: ZipEntry[] = [];
  for (const node of nodes) {
    if (node.type === "file") {
      out.push(node.entry);
    } else if (!collapsed.has(node.path)) {
      out.push(...flattenVisibleFiles(node.children, collapsed));
    }
  }
  return out;
}

function TreeBranch({
  nodes,
  depth,
  selectedId,
  collapsed,
  locale,
  downloadLabel,
  removeLabel,
  onToggleFolder,
  onSelect,
  onDownload,
  onRemove,
}: {
  nodes: ZipTreeNode[];
  depth: number;
  selectedId: string | null;
  collapsed: Set<string>;
  locale: string;
  downloadLabel: string;
  removeLabel: string;
  onToggleFolder: (path: string) => void;
  onSelect: (id: string) => void;
  onDownload: (entry: ZipEntry) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <>
      {nodes.map((node) => {
        if (node.type === "folder") {
          const isOpen = !collapsed.has(node.path);
          return (
            <div key={`dir:${node.path}`} role="treeitem" aria-expanded={isOpen}>
              <button
                type="button"
                onClick={() => onToggleFolder(node.path)}
                style={{ paddingLeft: `${depth * 12 + 8}px` }}
                className="flex h-8 w-full items-center gap-1.5 rounded-md pr-2 text-left text-[13px] text-foreground transition-colors hover:bg-accent/70"
              >
                <ChevronRightIcon
                  aria-hidden
                  className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform duration-150", isOpen && "rotate-90")}
                />
                {isOpen ? (
                  <FolderOpenIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                ) : (
                  <FolderIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
                )}
                <span className="min-w-0 flex-1 truncate font-medium">{node.name}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{node.count}</span>
              </button>
              {isOpen && (
                <div role="group">
                  <TreeBranch
                    nodes={node.children}
                    depth={depth + 1}
                    selectedId={selectedId}
                    collapsed={collapsed}
                    locale={locale}
                    downloadLabel={downloadLabel}
                    removeLabel={removeLabel}
                    onToggleFolder={onToggleFolder}
                    onSelect={onSelect}
                    onDownload={onDownload}
                    onRemove={onRemove}
                  />
                </div>
              )}
            </div>
          );
        }

        const active = node.entry.id === selectedId;
        return (
          <div
            key={node.entry.id}
            role="treeitem"
            aria-selected={active}
            className={cn(
              "group flex h-8 items-center gap-1 rounded-md pr-1 transition-colors",
              active ? "bg-accent text-foreground" : "text-foreground/90 hover:bg-accent/55",
            )}
          >
            <button
              type="button"
              onClick={() => onSelect(node.entry.id)}
              style={{ paddingLeft: `${depth * 12 + 10}px` }}
              className="flex h-full min-w-0 flex-1 items-center gap-2 pr-1 text-left text-[13px]"
              title={node.entry.path}
            >
              <EntryTypeIcon entry={node.entry} />
              <span className={cn("min-w-0 flex-1 truncate", active && "font-medium")}>{node.name}</span>
              <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums group-hover:hidden">
                {formatBytes(node.entry.data.length, locale)}
              </span>
            </button>
            <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex group-focus-within:flex">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`${downloadLabel}: ${node.entry.path}`}
                onClick={() => onDownload(node.entry)}
              >
                <DownloadIcon className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`${removeLabel}: ${node.entry.path}`}
                onClick={() => onRemove(node.entry.id)}
              >
                <XIcon className="size-3.5" />
              </Button>
            </div>
          </div>
        );
      })}
    </>
  );
}

export default function ZipFiles({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["zip-files"].ui;
  const galleryText = messages.components.gallery;
  const locale = useNumberLocale(lang);

  const [archiveName, setArchiveName] = useState(t.defaultName);
  const [entries, setEntries] = useState<ZipEntry[]>([]);
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [textViewMode, setTextViewMode] = useState<"code" | "rendered">("code");
  const [lightboxId, setLightboxId] = useState<string | null>(null);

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
          setCollapsed(new Set());
          setSelectedId(unpacked[0]?.id ?? null);
          setTextViewMode("code");
          return;
        }
      }
      const added: ZipEntry[] = await mapLimit(files, 1, async (file) => {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const path = safeEntryPath(file.name);
        return { id: crypto.randomUUID(), path, data: bytes, kind: entryKind(path) };
      });
      setEntries((current) => {
        const next = [...current, ...added];
        if (!selectedId && next[0]) setSelectedId(next[0].id);
        return next;
      });
      if (!selectedId && added[0]) setSelectedId(added[0].id);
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

  const needle = query.trim().toLowerCase();
  const visible = useMemo(
    () => (needle ? entries.filter((entry) => entry.path.toLowerCase().includes(needle)) : entries),
    [entries, needle],
  );
  const tree = useMemo(() => buildZipTree(visible), [visible]);
  const flatVisible = useMemo(() => flattenVisibleFiles(tree, needle ? new Set() : collapsed), [tree, collapsed, needle]);
  const totalBytes = useMemo(() => entries.reduce((sum, entry) => sum + entry.data.length, 0), [entries]);

  const activeEntry = useMemo(
    () => visible.find((e) => e.id === selectedId) ?? flatVisible[0] ?? visible[0] ?? null,
    [visible, selectedId, flatVisible],
  );

  function removeEntry(id: string) {
    setEntries((current) => {
      const idx = current.findIndex((e) => e.id === id);
      const next = current.filter((entry) => entry.id !== id);
      if (selectedId === id) {
        const fallback = next[Math.min(idx, next.length - 1)]?.id ?? null;
        setSelectedId(fallback);
      }
      return next;
    });
    if (lightboxId === id) setLightboxId(null);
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

  function toggleFolder(path: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  // Active preview content
  const textContent = useMemo(
    () => (activeEntry?.kind === "text" ? previewText(activeEntry.data) : null),
    [activeEntry],
  );
  const isHtmlPreviewable = Boolean(activeEntry && textContent && looksLikeHtml(activeEntry.path, textContent.text));
  const codeLang = activeEntry ? entryCodeLanguage(activeEntry.path) : "plain";
  const lineCount = useMemo(
    () => (textContent ? textContent.text.split(/\r?\n/).length : 0),
    [textContent],
  );

  // Active image preview & gallery lightbox
  const activeImageBlob = useMemo(
    () => (activeEntry?.kind === "image" ? new Blob([activeEntry.data.slice()], { type: entryMime(activeEntry.path) }) : null),
    [activeEntry],
  );
  const activeImageUrl = useObjectUrl(activeImageBlob);

  const imageEntries = useMemo(() => entries.filter((entry) => entry.kind === "image"), [entries]);
  const lightboxIndex = lightboxId ? imageEntries.findIndex((entry) => entry.id === lightboxId) : -1;
  const lightboxImage = lightboxIndex >= 0 ? imageEntries[lightboxIndex] : undefined;
  const lightboxBlob = useMemo(
    () => (lightboxImage ? new Blob([lightboxImage.data.slice()], { type: entryMime(lightboxImage.path) }) : null),
    [lightboxImage],
  );
  const lightboxUrl = useObjectUrl(lightboxBlob);

  const galleryItems: GalleryItem[] = imageEntries.map((entry) => ({
    id: entry.id,
    title: entry.path,
    src: entry.id === lightboxImage?.id ? (lightboxUrl ?? undefined) : undefined,
    meta: formatBytes(entry.data.length, locale),
    onDownload: () => downloadEntry(entry),
  }));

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
    <div data-workspace="" className="flex min-h-0 flex-1 flex-col">
      {/* Slim Explorer Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-background px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <FolderArchiveIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <label className="sr-only" htmlFor="zip-archive-name">
            {t.archiveName}
          </label>
          <div className="flex min-w-0 items-center">
            <span className="inline-grid max-w-[16rem] items-center">
              <span aria-hidden className="invisible col-start-1 row-start-1 truncate px-1.5 py-0.5 text-sm font-medium whitespace-pre">
                {archiveName || t.defaultName}
              </span>
              <input
                id="zip-archive-name"
                value={archiveName}
                onChange={(e) => setArchiveName(e.target.value)}
                className="col-start-1 row-start-1 w-full min-w-12 rounded px-1.5 py-0.5 text-sm font-medium transition-colors hover:bg-muted/70 focus:bg-card focus:ring-1 focus:ring-ring focus:outline-none"
              />
            </span>
            <span className="text-sm text-muted-foreground">.zip</span>
          </div>
          <span className="hidden text-xs text-muted-foreground tabular-nums sm:inline">
            · {t.summary(entries.length, formatBytes(totalBytes, locale))}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <FileInput multiple value={[]} onValueChange={addFiles}>
            <FileInputTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>
              <PlusIcon />
              {t.addFiles}
            </FileInputTrigger>
          </FileInput>
          <Button size="sm" onClick={downloadArchive}>
            <DownloadIcon />
            {t.downloadZip}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setEntries([]);
              setQuery("");
              setSelectedId(null);
              setLightboxId(null);
            }}
          >
            {t.clear}
          </Button>
        </div>
      </div>

      {/* 2-Pane File Explorer + Live Quick-Look Preview */}
      <div className="grid min-h-0 flex-1 md:grid-cols-[17.5rem_minmax(0,1fr)] lg:grid-cols-[19.5rem_minmax(0,1fr)]">
        {/* Left: Compact File Tree */}
        <aside
          aria-label={t.archiveName}
          className="flex min-h-0 flex-col border-b bg-side/45 md:border-r md:border-b-0"
        >
          <div className="border-b px-2.5 py-2">
            <div className="relative">
              <SearchIcon
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t.filter}
                aria-label={t.filter}
                className="h-8 w-full rounded-md border border-transparent bg-background/80 pr-2.5 pl-8 text-[13px] transition-colors placeholder:text-muted-foreground/80 hover:border-border focus:border-ring focus:bg-background focus:outline-none"
              />
            </div>
          </div>

          <div
            role="tree"
            tabIndex={0}
            aria-label={archiveName}
            onKeyDown={(e) => {
              if (flatVisible.length === 0) return;
              const idx = activeEntry ? flatVisible.findIndex((item) => item.id === activeEntry.id) : -1;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                const next = flatVisible[Math.min(flatVisible.length - 1, idx + 1)];
                if (next) setSelectedId(next.id);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                const prev = flatVisible[Math.max(0, idx - 1)];
                if (prev) setSelectedId(prev.id);
              }
            }}
            className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5 max-h-[38dvh] md:max-h-[calc(100dvh-7.5rem)] focus-visible:outline-none"
          >
            {tree.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">—</p>
            ) : (
              <TreeBranch
                nodes={tree}
                depth={0}
                selectedId={activeEntry?.id ?? null}
                collapsed={needle ? new Set() : collapsed}
                locale={locale}
                downloadLabel={t.download}
                removeLabel={t.remove}
                onToggleFolder={toggleFolder}
                onSelect={(id) => {
                  setSelectedId(id);
                  setTextViewMode("code");
                }}
                onDownload={downloadEntry}
                onRemove={removeEntry}
              />
            )}
          </div>
        </aside>

        {/* Right: Instant Quick-Look Preview */}
        <section aria-label={activeEntry?.path ?? t.preview} className="flex min-h-0 min-w-0 flex-col bg-background">
          {activeEntry ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-card/60 px-4 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <EntryTypeIcon entry={activeEntry} />
                  <p className="truncate text-[13.5px] font-medium" title={activeEntry.path}>
                    {activeEntry.path}
                  </p>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    · {formatBytes(activeEntry.data.length, locale)}
                    {textContent ? ` · ${lineCount} ln` : ""}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {isHtmlPreviewable && (
                    <SegmentedControl
                      aria-label={t.preview}
                      value={textViewMode}
                      onValueChange={setTextViewMode}
                      options={[
                        {
                          value: "code",
                          label: (
                            <span className="inline-flex items-center gap-1">
                              <Code2Icon className="size-3.5" />
                              HTML
                            </span>
                          ),
                        },
                        {
                          value: "rendered",
                          label: (
                            <span className="inline-flex items-center gap-1">
                              <EyeIcon className="size-3.5" />
                              {t.preview}
                            </span>
                          ),
                        },
                      ]}
                    />
                  )}
                  {textContent && <CopyButton value={textContent.text} size="sm" />}
                  {activeEntry.kind === "image" && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={galleryText.preview}
                      onClick={() => setLightboxId(activeEntry.id)}
                    >
                      <Maximize2Icon className="size-4" />
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => downloadEntry(activeEntry)}>
                    <DownloadIcon />
                    {t.download}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${t.remove}: ${activeEntry.path}`}
                    onClick={() => removeEntry(activeEntry.id)}
                  >
                    <Trash2Icon className="size-4" />
                  </Button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-auto md:max-h-[calc(100dvh-7.5rem)]">
                {activeEntry.kind === "text" && textContent ? (
                  isHtmlPreviewable && textViewMode === "rendered" ? (
                    <iframe
                      title={activeEntry.path}
                      srcDoc={textContent.text}
                      sandbox=""
                      className="h-full min-h-[26rem] w-full bg-white"
                    />
                  ) : (
                    <CodeView
                      ariaLabel={activeEntry.path}
                      code={textContent.truncated ? `${textContent.text}\n\n…` : textContent.text}
                      language={isHtmlPreviewable ? "html" : codeLang}
                      lineNumbers
                      wrap
                      className="min-h-full rounded-none border-0 bg-transparent"
                    />
                  )
                ) : activeEntry.kind === "image" && activeImageUrl ? (
                  <div className="grid min-h-[22rem] h-full place-items-center bg-muted/30 p-6">
                    <button
                      type="button"
                      onClick={() => setLightboxId(activeEntry.id)}
                      className="cursor-zoom-in overflow-hidden rounded-lg border bg-card shadow-xs transition-transform hover:scale-[1.01]"
                    >
                      <img
                        src={activeImageUrl}
                        alt={activeEntry.path}
                        className="max-h-[min(64dvh,34rem)] max-w-full object-contain"
                      />
                    </button>
                  </div>
                ) : (
                  <div className="grid min-h-[22rem] h-full place-content-center justify-items-center gap-3 p-8 text-center">
                    <FileIcon aria-hidden className="size-10 stroke-[1.25] text-muted-foreground/70" />
                    <div className="grid gap-0.5">
                      <p className="text-sm font-medium">{entryFileName(activeEntry.path)}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {entryMime(activeEntry.path)} · {formatBytes(activeEntry.data.length, locale)}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => downloadEntry(activeEntry)}>
                      <DownloadIcon />
                      {t.download}
                    </Button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="grid min-h-[20rem] flex-1 place-content-center text-sm text-muted-foreground">—</div>
          )}
        </section>
      </div>

      <ImageGallery
        items={galleryItems}
        index={lightboxIndex >= 0 ? lightboxIndex : null}
        onIndexChange={(next) => setLightboxId(next === null ? null : (imageEntries[next]?.id ?? null))}
      />
    </div>
  );
}
