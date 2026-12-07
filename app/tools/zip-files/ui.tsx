import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { type FormEvent, useEffect, useEffectEvent, useId, useMemo, useRef, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { DropStage } from "~/components/file-drop";
import {
  ChevronRightIcon,
  CodeIcon,
  DownloadIcon,
  EyeIcon,
  FileCodeIcon,
  FileIcon,
  FileTextIcon,
  FileWarningIcon,
  FolderArchiveIcon,
  FolderIcon,
  FolderOpenIcon,
  ImageIcon,
  LoaderCircleIcon,
  LockIcon,
  LockOpenIcon,
  Maximize2Icon,
  PlusIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "~/components/icons";
import { ImageGallery, type GalleryItem } from "~/components/image-gallery";
import { MainButton } from "~/components/main-button";
import { PasswordField } from "~/components/password-field";
import { Button } from "~/components/ui/button";
import { buttonVariants } from "~/components/ui/button-variants";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { WorkspaceEmpty } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { mapLimit } from "~/lib/limit";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import { isZipBytes } from "~/lib/xlsx";
import { EntryError, extractRecord, packArchive, readArchive, type ArchiveProblem, type EntryProblem, type PackFile } from "./archive";
import {
  archiveContents,
  buildZipTree,
  countLines,
  entryCodeLanguage,
  entryFileName,
  entryKind,
  entryMime,
  extractionPlan,
  folderName,
  folderWriter,
  freeFolderName,
  insideFolder,
  isEncrypted,
  knownProblem,
  looksLikeHtml,
  methodName,
  previewText,
  safeEntryPath,
  shouldStore,
  uniquePaths,
  type ZipEntry,
  type ZipFolder,
  type ZipTreeNode,
} from "./logic";

declare global {
  interface Window {
    showDirectoryPicker?: (options?: {
      id?: string;
      mode?: "read" | "readwrite";
      startIn?: "desktop" | "documents" | "downloads";
    }) => Promise<FileSystemDirectoryHandle>;
  }
}

type Texts = Messages["tools"]["zip-files"]["ui"];
type OpenProblem = ArchiveProblem | "empty" | "unreadable";
type Problem = EntryProblem | "unreadable";
type Loaded = { entry: ZipEntry; data: Uint8Array<ArrayBuffer> } | { entry: ZipEntry; problem: Problem };
type Notice = { text: string; tone: "info" | "error" };
type Progress = { kind: "extract" | "pack"; done: number; total: number };

const cacheLimit = 32 * 1024 * 1024;
const iconClass = "size-3.5 shrink-0 text-muted-foreground";

function problemOf(error: unknown): Problem {
  return error instanceof EntryError ? error.problem : "unreadable";
}

function describeProblem(t: Texts, entry: ZipEntry, problem: Problem) {
  if (problem === "method") return t.entryProblems.method(methodName(entry.source.type === "archive" ? entry.source.record.method : 0));
  return t.entryProblems[problem];
}

function listNames(paths: string[]) {
  const names = paths.slice(0, 3).map(entryFileName).join(", ");
  return paths.length > 3 ? `${names}…` : names;
}

function storedSize(entry: ZipEntry) {
  return entry.source.type === "archive" ? entry.source.record.compressedSize : entry.size;
}

function useEntryBytes(entry: ZipEntry | null, enabled: boolean, read: (entry: ZipEntry) => Promise<Uint8Array<ArrayBuffer>>) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const load = useEffectEvent(read);
  useEffect(() => {
    if (!entry || !enabled) return;
    let live = true;
    load(entry).then(
      (data) => {
        if (live) setLoaded({ entry, data });
      },
      (error: unknown) => {
        if (live) setLoaded({ entry, problem: problemOf(error) });
      },
    );
    return () => {
      live = false;
    };
  }, [entry, enabled]);
  return loaded && loaded.entry === entry ? loaded : null;
}

function EntryTypeIcon({ entry, locked }: { entry: ZipEntry; locked: boolean }) {
  if (locked) return <LockIcon aria-hidden className={iconClass} />;
  if (entry.kind === "image") return <ImageIcon aria-hidden className={iconClass} />;
  if (entry.kind === "text") {
    return entryCodeLanguage(entry.path) === "plain" ? <FileTextIcon aria-hidden className={iconClass} /> : <FileCodeIcon aria-hidden className={iconClass} />;
  }
  return <FileIcon aria-hidden className={iconClass} />;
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

type TreeProps = {
  nodes: ZipTreeNode[];
  depth: number;
  selectedId: string | null;
  collapsed: Set<string>;
  locale: string;
  texts: Texts;
  isLocked: (entry: ZipEntry) => boolean;
  onToggleFolder: (path: string) => void;
  onSelect: (id: string) => void;
  onDownload: (entry: ZipEntry) => void;
  onRemove: (id: string) => void;
  onRemoveFolder: (path: string) => void;
};

function TreeBranch(props: TreeProps) {
  const { nodes, depth, selectedId, collapsed, locale, texts, isLocked, onToggleFolder, onSelect, onDownload, onRemove, onRemoveFolder } = props;
  return (
    <>
      {nodes.map((node) => {
        if (node.type === "folder") {
          const isOpen = !collapsed.has(node.path) && node.children.length > 0;
          return (
            <div key={`dir:${node.path}`} role="treeitem" aria-expanded={isOpen} aria-selected={false}>
              <div className="group flex h-8 items-center gap-1 rounded-md pr-1 transition-colors hover:bg-accent/70">
                <button
                  type="button"
                  onClick={() => onToggleFolder(node.path)}
                  style={{ paddingLeft: `${depth * 12 + 8}px` }}
                  className="flex h-full min-w-0 flex-1 items-center gap-1.5 pr-1 text-left text-[13px] text-foreground"
                >
                  <ChevronRightIcon aria-hidden className={cn(iconClass, "transition-transform duration-150", isOpen && "rotate-90")} />
                  {isOpen ? <FolderOpenIcon aria-hidden className={iconClass} /> : <FolderIcon aria-hidden className={iconClass} />}
                  <span className="min-w-0 flex-1 truncate font-medium">{node.name}</span>
                  <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums group-focus-within:hidden group-hover:hidden">{node.count}</span>
                </button>
                <div className="hidden shrink-0 items-center group-focus-within:flex group-hover:flex">
                  <Button variant="ghost" size="icon-xs" aria-label={`${texts.remove}: ${node.path}`} onClick={() => onRemoveFolder(node.path)}>
                    <XIcon className="size-3.5" />
                  </Button>
                </div>
              </div>
              {isOpen && (
                <div role="group">
                  <TreeBranch {...props} nodes={node.children} depth={depth + 1} />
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
              <EntryTypeIcon entry={node.entry} locked={isLocked(node.entry)} />
              <span className={cn("min-w-0 flex-1 truncate", active && "font-medium")}>{node.name}</span>
              <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums group-focus-within:hidden group-hover:hidden">
                {formatBytes(node.entry.size, locale)}
              </span>
            </button>
            <div className="hidden shrink-0 items-center gap-0.5 group-focus-within:flex group-hover:flex">
              <Button variant="ghost" size="icon-xs" aria-label={`${texts.download}: ${node.entry.path}`} onClick={() => onDownload(node.entry)}>
                <DownloadIcon className="size-3.5" />
              </Button>
              <Button variant="ghost" size="icon-xs" aria-label={`${texts.remove}: ${node.entry.path}`} onClick={() => onRemove(node.entry.id)}>
                <XIcon className="size-3.5" />
              </Button>
            </div>
          </div>
        );
      })}
    </>
  );
}

function PasswordPrompt({ texts, onUnlock }: { texts: Texts; onUnlock: (password: string) => Promise<boolean> }) {
  const t = texts.password;
  const id = useId();
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [working, setWorking] = useState(false);
  const [wrong, setWrong] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!password || working) return;
    setWorking(true);
    const accepted = await onUnlock(password);
    setWorking(false);
    if (!accepted) {
      setWrong(true);
      field.current?.select();
    }
  }

  return (
    <form onSubmit={submit} className="grid h-full min-h-[22rem] place-content-center justify-items-center gap-4 p-8 text-center">
      <LockIcon aria-hidden className="size-9 stroke-[1.25] text-muted-foreground/70" />
      <div className="grid gap-1">
        <p className="text-sm font-medium">{t.title}</p>
        <p className="text-xs text-pretty text-muted-foreground">{t.hint}</p>
      </div>
      <div className="grid w-full max-w-80 gap-2 text-left">
        <PasswordField
          ref={field}
          aria-label={t.label}
          value={password}
          onValueChange={(value) => {
            setPassword(value);
            setWrong(false);
          }}
          visible={visible}
          onVisibleChange={setVisible}
          toggle
          autoComplete="current-password"
          aria-invalid={wrong}
          aria-describedby={`${id}-note`}
          autoFocus
        />
        <p id={`${id}-note`} aria-live="polite" className={cn("min-h-5 text-xs text-pretty", wrong ? "text-destructive" : "text-muted-foreground")}>
          {wrong ? t.wrong : t.local}
        </p>
      </div>
      <Button type="submit" size="sm" className="w-full max-w-80" disabled={!password || working}>
        {working ? <LoaderCircleIcon className="animate-spin" /> : <LockOpenIcon />}
        {t.open}
      </Button>
    </form>
  );
}

function EntryMessage({ text }: { text: string }) {
  return (
    <div className="grid h-full min-h-[22rem] place-content-center justify-items-center gap-3 p-8 text-center">
      <FileWarningIcon aria-hidden className="size-10 stroke-[1.25] text-muted-foreground/70" />
      <p className="max-w-sm text-sm text-pretty text-muted-foreground">{text}</p>
    </div>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <div role="status" className="grid h-full min-h-[22rem] place-items-center">
      <LoaderCircleIcon aria-hidden className="size-5 animate-spin text-muted-foreground" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

export default function ZipFiles({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const t = messages.tools["zip-files"].ui;
  const galleryText = messages.components.gallery;
  const locale = useNumberLocale(lang);

  const [archiveName, setArchiveName] = useState(t.defaultName);
  const [entries, setEntries] = useState<ZipEntry[]>([]);
  const [folders, setFolders] = useState<ZipFolder[]>([]);
  const [password, setPassword] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [problem, setProblem] = useState<OpenProblem | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [progressShown, setProgressShown] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [textViewMode, setTextViewMode] = useState<"code" | "rendered">("code");
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const cache = useRef(new Map<string, Uint8Array<ArrayBuffer>>());
  const working = progress !== null;
  const fromArchive = folders.length > 0 || entries.some((entry) => entry.source.type === "archive");

  useEffect(() => {
    if (!working) return;
    const timer = setTimeout(() => setProgressShown(true), 300);
    return () => {
      clearTimeout(timer);
      setProgressShown(false);
    };
  }, [working]);

  function isLocked(entry: ZipEntry) {
    return password === null && isEncrypted(entry) && knownProblem(entry) === null;
  }

  async function readEntry(entry: ZipEntry, keep = true) {
    if (entry.source.type === "file") return entry.source.data;
    const cached = cache.current.get(entry.id);
    if (cached) return cached;
    const data = await extractRecord(entry.source.blob, entry.source.record, password ?? "");
    if (keep && data.length <= cacheLimit) cache.current.set(entry.id, data);
    return data;
  }

  function reset() {
    cache.current.clear();
    setArchiveName(t.defaultName);
    setEntries([]);
    setFolders([]);
    setPassword(null);
    setQuery("");
    setNotice(null);
    setSelectedId(null);
    setCollapsed(new Set());
    setLightboxId(null);
  }

  async function openArchive(file: File) {
    let read: Awaited<ReturnType<typeof readArchive>>;
    try {
      read = await readArchive(file);
    } catch {
      setProblem("unreadable");
      return;
    }
    if ("problem" in read) {
      setProblem(read.problem);
      return;
    }
    const contents = archiveContents(file, read.records, crypto.randomUUID());
    if (contents.entries.length === 0 && contents.folders.length === 0) {
      setProblem("empty");
      return;
    }
    cache.current.clear();
    setPassword(null);
    setArchiveName(baseName(file.name) || t.defaultName);
    setEntries(contents.entries);
    setFolders(contents.folders);
    setCollapsed(new Set());
    setSelectedId(contents.entries[0]?.id ?? null);
    setTextViewMode("code");
  }

  async function addFiles(files: File[]) {
    if (files.length === 0 || working) return;
    const empty = entries.length === 0 && folders.length === 0;
    setProblem(null);
    setNotice(null);
    try {
      if (empty && files.length === 1) {
        const [first] = files;
        if (/\.zip$/i.test(first.name) || isZipBytes(new Uint8Array(await first.slice(0, 4).arrayBuffer()))) {
          await openArchive(first);
          return;
        }
      }
      const added = await mapLimit(files, 1, async (file): Promise<ZipEntry> => {
        const data = new Uint8Array(await file.arrayBuffer());
        const path = safeEntryPath(file.name);
        return { id: crypto.randomUUID(), path, size: data.length, modified: file.lastModified || null, kind: entryKind(path), source: { type: "file", data } };
      });
      setEntries((current) => [...current, ...added]);
      if (!selectedId && added[0]) setSelectedId(added[0].id);
    } catch {
      if (empty) setProblem("unreadable");
      else setNotice({ tone: "error", text: t.problems.unreadable });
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
  const visible = useMemo(() => (needle ? entries.filter((entry) => entry.path.toLowerCase().includes(needle)) : entries), [entries, needle]);
  const visibleFolders = useMemo(
    () => (needle ? folders.filter((folder) => folder.path.toLowerCase().includes(needle)) : folders),
    [folders, needle],
  );
  const shownCollapsed = useMemo(() => (needle ? new Set<string>() : collapsed), [needle, collapsed]);
  const tree = useMemo(() => buildZipTree(visible, visibleFolders), [visible, visibleFolders]);
  const flatVisible = useMemo(() => flattenVisibleFiles(tree, shownCollapsed), [tree, shownCollapsed]);
  const totalBytes = useMemo(() => entries.reduce((sum, entry) => sum + entry.size, 0), [entries]);
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }), [locale]);

  const activeEntry = useMemo(
    () => visible.find((entry) => entry.id === selectedId) ?? flatVisible[0] ?? visible[0] ?? null,
    [visible, selectedId, flatVisible],
  );
  const activeLocked = activeEntry ? isLocked(activeEntry) : false;
  const activeKnown = activeEntry ? knownProblem(activeEntry) : null;
  const activeBytes = useEntryBytes(activeEntry, Boolean(activeEntry && !activeLocked && !activeKnown && activeEntry.kind !== "other"), readEntry);
  const activeData = activeBytes && "data" in activeBytes ? activeBytes.data : null;
  const activeProblem: Problem | null = activeKnown ?? (activeBytes && "problem" in activeBytes ? activeBytes.problem : null);

  const textContent = useMemo(() => (activeEntry?.kind === "text" && activeData ? previewText(activeData) : null), [activeEntry, activeData]);
  const lineCount = useMemo(() => (activeEntry?.kind === "text" && activeData ? countLines(activeData) : 0), [activeEntry, activeData]);
  const isHtmlPreviewable = Boolean(activeEntry && textContent && looksLikeHtml(activeEntry.path, textContent.text));
  const codeLang = activeEntry ? entryCodeLanguage(activeEntry.path) : "plain";

  const activeImageBlob = useMemo(
    () => (activeEntry?.kind === "image" && activeData ? new Blob([activeData], { type: entryMime(activeEntry.path) }) : null),
    [activeEntry, activeData],
  );
  const activeImageUrl = useObjectUrl(activeImageBlob);

  const imageEntries = useMemo(
    () => entries.filter((entry) => entry.kind === "image" && knownProblem(entry) === null && !(password === null && isEncrypted(entry))),
    [entries, password],
  );
  const lightboxIndex = lightboxId ? imageEntries.findIndex((entry) => entry.id === lightboxId) : -1;
  const lightboxImage = lightboxIndex >= 0 ? imageEntries[lightboxIndex] : null;
  const lightboxBytes = useEntryBytes(lightboxImage, lightboxImage !== null, readEntry);
  const lightboxBlob = useMemo(
    () => (lightboxImage && lightboxBytes && "data" in lightboxBytes ? new Blob([lightboxBytes.data], { type: entryMime(lightboxImage.path) }) : null),
    [lightboxImage, lightboxBytes],
  );
  const lightboxUrl = useObjectUrl(lightboxBlob);

  function askPassword(id: string) {
    setSelectedId(id);
    setNotice({ tone: "info", text: t.password.first });
  }

  async function unlock(candidate: string) {
    const probes = entries
      .filter((entry) => isEncrypted(entry) && knownProblem(entry) === null)
      .sort((a, b) => storedSize(a) - storedSize(b))
      .slice(0, 3);
    for (const probe of probes) {
      if (probe.source.type !== "archive") continue;
      try {
        const data = await extractRecord(probe.source.blob, probe.source.record, candidate);
        if (data.length <= cacheLimit) cache.current.set(probe.id, data);
        break;
      } catch (error) {
        if (problemOf(error) === "password") return false;
      }
    }
    setPassword(candidate);
    setNotice({ tone: "info", text: t.password.unlocked });
    return true;
  }

  function tracker(kind: Progress["kind"], total: number) {
    let last = 0;
    setProgress({ kind, done: 0, total });
    return (done: number) => {
      const now = performance.now();
      if (done < total && now - last < 120) return;
      last = now;
      setProgress({ kind, done, total });
    };
  }

  async function downloadEntry(entry: ZipEntry) {
    if (isLocked(entry)) return askPassword(entry.id);
    try {
      const data = await readEntry(entry);
      saveBlob(new Blob([data], { type: entryMime(entry.path) }), entryFileName(entry.path));
    } catch (error) {
      setNotice({ tone: "error", text: `${entryFileName(entry.path)}: ${describeProblem(t, entry, problemOf(error))}` });
    }
  }

  async function downloadArchive() {
    if (working || (entries.length === 0 && folders.length === 0)) return;
    const locked = entries.find(isLocked);
    if (locked) return askPassword(locked.id);
    setNotice(null);
    const name = `${archiveName.trim().replace(/\.zip$/i, "") || t.defaultName}.zip`;
    const paths = uniquePaths(entries.map((entry) => entry.path));
    const track = tracker("pack", entries.length);
    const files: PackFile[] = [];
    const failed: string[] = [];
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      try {
        files.push({ path: paths[index], data: await readEntry(entry, false), modified: entry.modified, store: shouldStore(entry) });
      } catch {
        failed.push(paths[index]);
      }
      track(index + 1);
    }
    try {
      const taken = new Set(paths.map((path) => path.toLowerCase()));
      const bytes = packArchive(files, folders.filter((folder) => !taken.has(folder.path.toLowerCase())));
      saveBlob(new Blob([bytes], { type: "application/zip" }), name);
      if (failed.length > 0) setNotice({ tone: "error", text: t.leftOut(failed.length, listNames(failed)) });
    } catch {
      setNotice({ tone: "error", text: t.packFailed });
    } finally {
      setProgress(null);
    }
  }

  async function extractAll() {
    if (working || (entries.length === 0 && folders.length === 0)) return;
    const locked = entries.find(isLocked);
    if (locked) return askPassword(locked.id);
    if (!window.showDirectoryPicker) {
      setNotice({ tone: "info", text: t.noFolders });
      return;
    }
    let root: FileSystemDirectoryHandle;
    try {
      root = await window.showDirectoryPicker({ id: "zip-files", mode: "readwrite", startIn: "downloads" });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setNotice({ tone: "error", text: t.folderFailed });
      return;
    }
    setNotice(null);
    const paths = uniquePaths(entries.map((entry) => entry.path));
    const plan = extractionPlan(folderName(archiveName.trim().replace(/\.zip$/i, ""), t.defaultName), [
      ...paths,
      ...folders.map((folder) => folder.path),
    ]);
    const track = tracker("extract", entries.length);
    const failed: string[] = [];
    let saved = 0;
    try {
      const target = await freeFolderName(root, plan.folder);
      const writer = folderWriter(await root.getDirectoryHandle(target, { create: true }));
      for (const folder of folders) {
        const path = folder.path.slice(plan.strip.length);
        if (!path) continue;
        try {
          await writer.folder(path);
        } catch {
          failed.push(folder.path);
        }
      }
      for (let index = 0; index < entries.length; index += 1) {
        try {
          await writer.file(paths[index].slice(plan.strip.length), await readEntry(entries[index], false));
          saved += 1;
        } catch {
          failed.push(paths[index]);
        }
        track(index + 1);
      }
      const done = t.extracted(saved, formatNumber(saved, locale), target);
      setNotice(failed.length > 0 ? { tone: "error", text: `${done} ${t.notSaved(failed.length, listNames(failed))}` } : { tone: "info", text: done });
    } catch {
      setNotice({ tone: "error", text: t.folderFailed });
    } finally {
      setProgress(null);
    }
  }

  function removeEntry(id: string) {
    const index = entries.findIndex((entry) => entry.id === id);
    const next = entries.filter((entry) => entry.id !== id);
    cache.current.delete(id);
    setEntries(next);
    if (activeEntry?.id === id) setSelectedId(next[Math.min(index, next.length - 1)]?.id ?? null);
    if (lightboxId === id) setLightboxId(null);
  }

  function removeFolder(path: string) {
    const next = entries.filter((entry) => !insideFolder(entry.path, path));
    setEntries(next);
    setFolders(folders.filter((folder) => !insideFolder(folder.path, path)));
    if (activeEntry && insideFolder(activeEntry.path, path)) setSelectedId(next[0]?.id ?? null);
  }

  function toggleFolder(path: string) {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  const galleryItems: GalleryItem[] = imageEntries.map((entry) => ({
    id: entry.id,
    title: entry.path,
    src: entry.id === lightboxImage?.id ? (lightboxUrl ?? undefined) : undefined,
    meta: formatBytes(entry.size, locale),
    onDownload: () => void downloadEntry(entry),
  }));

  if (entries.length === 0 && folders.length === 0) {
    return (
      <WorkspaceEmpty className="gap-3">
        <FileInput className="flex flex-1 flex-col" multiple value={[]} onValueChange={addFiles}>
          <DropStage title={t.dropTitle} hint={t.dropHint} choose={t.choose} pasteTarget="document" />
        </FileInput>
        {problem && (
          <p role="alert" className="max-w-md self-center text-center text-sm text-pretty text-destructive">
            {t.problems[problem]}
          </p>
        )}
      </WorkspaceEmpty>
    );
  }

  const progressText = progress
    ? (progress.kind === "extract" ? t.extracting : t.packing)(formatNumber(progress.done, locale), formatNumber(progress.total, locale))
    : null;
  const activeMeta = activeEntry
    ? [
        formatBytes(activeEntry.size, locale),
        activeEntry.modified === null ? null : dateFormat.format(activeEntry.modified),
        textContent ? t.lines(lineCount, formatNumber(lineCount, locale)) : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <div data-workspace="" className="flex min-h-0 flex-1 flex-col">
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
                size={1}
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

        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <FileInput multiple value={[]} onValueChange={addFiles}>
            <FileInputTrigger className={buttonVariants({ variant: "outline", size: "sm" })}>
              <PlusIcon />
              {t.addFiles}
            </FileInputTrigger>
          </FileInput>
          {fromArchive ? (
            <>
              <MainButton size="sm" disabled={working} onClick={() => void extractAll()}>
                <FolderOpenIcon />
                {t.extractAll}
              </MainButton>
              <Button variant="outline" size="sm" disabled={working} onClick={() => void downloadArchive()}>
                <DownloadIcon />
                {t.downloadZip}
              </Button>
            </>
          ) : (
            <MainButton size="sm" disabled={working} onClick={() => void downloadArchive()}>
              <DownloadIcon />
              {t.downloadZip}
            </MainButton>
          )}
          <Button variant="ghost" size="sm" disabled={working} onClick={reset}>
            {t.clear}
          </Button>
        </div>
      </div>

      {((progress && progressShown) || (!progress && notice)) && (
        <div className="flex items-start gap-2 border-b bg-muted/35 px-4 py-1.5 text-[13px]">
          {progress ? (
            <p role="status" className="flex items-center gap-2 py-0.5 text-muted-foreground tabular-nums">
              <LoaderCircleIcon aria-hidden className="size-3.5 animate-spin" />
              {progressText}
            </p>
          ) : notice ? (
            <>
              <p
                role={notice.tone === "error" ? "alert" : "status"}
                className={cn("min-w-0 flex-1 py-0.5 text-pretty", notice.tone === "error" ? "text-destructive" : "text-muted-foreground")}
              >
                {notice.text}
              </p>
              <Button variant="ghost" size="icon-xs" aria-label={t.dismiss} onClick={() => setNotice(null)}>
                <XIcon className="size-3.5" />
              </Button>
            </>
          ) : null}
        </div>
      )}

      <div className="grid min-h-0 flex-1 md:grid-cols-[17.5rem_minmax(0,1fr)] lg:grid-cols-[19.5rem_minmax(0,1fr)]">
        <aside aria-label={t.archiveName} className="flex min-h-0 flex-col border-b bg-side/45 md:border-r md:border-b-0">
          <div className="border-b px-2.5 py-2">
            <div className="relative">
              <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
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
            className="max-h-[38dvh] min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1.5 focus-visible:outline-none md:max-h-[calc(100dvh-7.5rem)]"
          >
            {tree.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">—</p>
            ) : (
              <TreeBranch
                nodes={tree}
                depth={0}
                selectedId={activeEntry?.id ?? null}
                collapsed={shownCollapsed}
                locale={locale}
                texts={t}
                isLocked={isLocked}
                onToggleFolder={toggleFolder}
                onSelect={(id) => {
                  setSelectedId(id);
                  setTextViewMode("code");
                }}
                onDownload={(entry) => void downloadEntry(entry)}
                onRemove={removeEntry}
                onRemoveFolder={removeFolder}
              />
            )}
          </div>
        </aside>

        <section aria-label={activeEntry?.path ?? t.preview} className="flex min-h-0 min-w-0 flex-col bg-background">
          {activeEntry ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-card/60 px-4 py-2">
                <div className="flex min-w-0 items-center gap-2">
                  <EntryTypeIcon entry={activeEntry} locked={activeLocked} />
                  <p className="truncate text-[13.5px] font-medium" title={activeEntry.path}>
                    {activeEntry.path}
                  </p>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">· {activeMeta}</span>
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
                              <CodeIcon className="size-3.5" />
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
                  {activeImageUrl && (
                    <Button variant="ghost" size="icon-sm" aria-label={galleryText.preview} onClick={() => setLightboxId(activeEntry.id)}>
                      <Maximize2Icon className="size-4" />
                    </Button>
                  )}
                  <Button variant="outline" size="sm" disabled={activeLocked || activeKnown !== null} onClick={() => void downloadEntry(activeEntry)}>
                    <DownloadIcon />
                    {t.download}
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`${t.remove}: ${activeEntry.path}`} onClick={() => removeEntry(activeEntry.id)}>
                    <Trash2Icon className="size-4" />
                  </Button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-auto md:max-h-[calc(100dvh-7.5rem)]">
                {activeLocked ? (
                  <PasswordPrompt texts={t} onUnlock={unlock} />
                ) : activeProblem ? (
                  <EntryMessage text={describeProblem(t, activeEntry, activeProblem)} />
                ) : activeEntry.kind === "text" ? (
                  textContent ? (
                    isHtmlPreviewable && textViewMode === "rendered" ? (
                      <iframe title={activeEntry.path} srcDoc={textContent.text} sandbox="" className="h-full min-h-[26rem] w-full bg-white" />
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
                  ) : (
                    <Loading label={t.loading} />
                  )
                ) : activeEntry.kind === "image" ? (
                  activeImageUrl ? (
                    <div className="grid h-full min-h-[22rem] place-items-center bg-muted/30 p-6">
                      <button
                        type="button"
                        onClick={() => setLightboxId(activeEntry.id)}
                        className="cursor-zoom-in overflow-hidden rounded-lg border bg-card shadow-xs transition-transform hover:scale-[1.01]"
                      >
                        <img src={activeImageUrl} alt={activeEntry.path} className="max-h-[min(64dvh,34rem)] max-w-full object-contain" />
                      </button>
                    </div>
                  ) : (
                    <Loading label={t.loading} />
                  )
                ) : (
                  <div className="grid h-full min-h-[22rem] place-content-center justify-items-center gap-3 p-8 text-center">
                    <FileIcon aria-hidden className="size-10 stroke-[1.25] text-muted-foreground/70" />
                    <div className="grid gap-0.5">
                      <p className="text-sm font-medium">{entryFileName(activeEntry.path)}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {entryMime(activeEntry.path)} · {formatBytes(activeEntry.size, locale)}
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => void downloadEntry(activeEntry)}>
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
