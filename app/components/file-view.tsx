import { FileInputTrigger } from "@ui-sdk/react/file-input";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { Ask } from "~/components/ask";
import {
  DatabaseIcon,
  FileCodeIcon,
  FileIcon,
  FileMusicIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FileVideoCameraIcon,
  FolderArchiveIcon,
  ImageIcon,
  MapIcon,
  UploadIcon,
  XIcon,
  type IconComponent,
} from "~/components/icons";
import { ToolList } from "~/components/tool-list";
import { useLang, useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { shownIn, visitorView } from "~/lib/country";
import { diagnoseFiles, type Diagnosis, type Finding } from "~/lib/diagnose";
import { type FileKind, isKind, kindsOf } from "~/lib/file-kinds";
import { extensionOf, formatBytes } from "~/lib/files";
import { handOff } from "~/lib/handoff";
import { useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import { toolById, toolHref, toolsTaking } from "~/lib/registry";
import type { ToolId, ToolInfo } from "~/lib/types";

const kindIcons: Record<FileKind, IconComponent> = {
  pdf: FileTextIcon,
  image: ImageIcon,
  video: FileVideoCameraIcon,
  audio: FileMusicIcon,
  xml: FileCodeIcon,
};

function findingText(finding: Finding, size: string, texts: Messages["home"]["suggest"]): string {
  switch (finding.reason) {
    case "gps":
      return texts.gps(finding.camera);
    case "heic":
      return texts.heic(finding.count, finding.gps);
    case "svg":
      return texts.svg;
    case "largeImage":
      return texts.image(size, finding.count);
    case "manyImages":
      return texts.manyImages(finding.count);
    case "encryptedPdf":
      return texts.encryptedPdf;
    case "manyPdfs":
      return texts.manyPdfs(finding.count);
    case "largePdf":
      return texts.pdf(size, finding.pages);
    case "docx":
      return texts.docx;
    case "invoice":
      return texts.invoice(finding.count, finding.standard);
    case "zipArchive":
      return texts.zipArchive(finding.count);
    case "spreadsheet":
      return texts.spreadsheet(finding.format);
    case "markdown":
      return texts.markdown;
    case "sql":
      return texts.sql;
    case "sqlite":
      return texts.sqlite;
    case "map":
      return texts.map;
    case "subtitle":
      return texts.subtitle;
    case "json":
      return texts.json;
    case "config":
      return texts.config(finding.format);
    case "manyVideos":
      return texts.manyVideos(finding.count);
    case "largeVideo":
      return texts.video(size);
    case "manyAudios":
      return texts.manyAudios(finding.count);
    case "audio":
      return texts.audio;
  }
}

function detailLine(size: string, diagnosis: Diagnosis | null, texts: Messages["home"]["facts"]) {
  const parts = [size];
  const facts = diagnosis?.facts;
  if (facts?.pages) parts.push(texts.pages(facts.pages));
  if (facts?.encrypted) parts.push(texts.encrypted);
  if (facts?.location) parts.push(texts.gps);
  if (facts?.camera) parts.push(facts.camera);
  if (facts?.invoice) parts.push(facts.invoice);
  if (facts?.xmlCount) parts.push(texts.xmls(facts.xmlCount));
  if (facts?.zipFiles) parts.push(texts.zipFiles(facts.zipFiles));
  if (facts?.format) parts.push(texts.formats[facts.format]);
  return parts.join(" · ");
}

function extraToolsFor(finding: Finding | null): ToolInfo[] {
  if (!finding) return [];
  if (finding.reason === "spreadsheet") {
    return finding.format === "csv"
      ? [toolById("table-viewer"), toolById("data-classifier"), toolById("sql-playground"), toolById("csv-json"), toolById("zip-files")]
      : [toolById("table-viewer"), toolById("excel-to-pdf"), toolById("data-classifier"), toolById("sql-playground"), toolById("zip-files")];
  }
  if (finding.reason === "markdown") {
    return [toolById("markdown-latex"), toolById("word-counter"), toolById("zip-files")];
  }
  if (finding.reason === "sql") {
    return [toolById("sql-formatter"), toolById("sql-playground"), toolById("diagram-editor"), toolById("zip-files")];
  }
  if (finding.reason === "sqlite") {
    return [toolById("sql-playground"), toolById("zip-files")];
  }
  if (finding.reason === "map") {
    return [toolById("map-viewer"), toolById("json-formatter"), toolById("zip-files")];
  }
  if (finding.reason === "subtitle") {
    return [toolById("subtitle-editor"), toolById("text-cleaner"), toolById("zip-files")];
  }
  if (finding.reason === "json") {
    return [toolById("json-formatter"), toolById("data-converter"), toolById("csv-json"), toolById("zip-files")];
  }
  if (finding.reason === "config") {
    return [toolById("data-converter"), toolById("text-diff"), toolById("zip-files")];
  }
  if (finding.reason === "docx") {
    return [toolById("pdf-word"), toolById("zip-files")];
  }
  if (finding.reason === "zipArchive") {
    return [toolById("zip-files")];
  }
  return [];
}

const openedDirectly = new WeakSet<File[]>();

function directTool(finding: Finding | null): ToolId | undefined {
  return finding?.reason === "invoice" && finding.standard ? finding.id : undefined;
}

function sectionsFor(files: File[]) {
  const shown = new Set<ToolId>();
  const view = visitorView();
  return kindsOf(files)
    .map((kind) => {
      const tools = toolsTaking(kind).filter((tool) => !shown.has(tool.id) && shownIn(tool, view));
      for (const tool of tools) shown.add(tool.id);
      return { kind, count: files.filter((file) => isKind(file, kind)).length, tools };
    })
    .filter((section) => section.tools.length > 0);
}

export function FileView({ files, onClear }: { files: File[]; onClear: () => void }) {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.home;
  const locale = useNumberLocale(lang);
  const navigate = useNavigate();
  const [diagnosed, setDiagnosed] = useState<{ files: File[]; result: Diagnosis } | null>(null);
  const [first] = files;
  const size = formatBytes(
    files.reduce((total, file) => total + file.size, 0),
    locale,
  );

  useEffect(() => {
    let cancelled = false;
    async function run() {
      let result: Diagnosis;
      try {
        result = await diagnoseFiles(files);
      } catch {
        return;
      }
      if (cancelled) return;
      setDiagnosed({ files, result });
      const direct = directTool(result.finding);
      if (!direct || openedDirectly.has(files)) return;
      openedDirectly.add(files);
      handOff(files);
      void navigate(toolHref(toolById(direct), lang));
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [files, lang, navigate]);

  const diagnosis = diagnosed?.files === files ? diagnosed.result : null;
  const finding = diagnosis?.finding ?? null;
  const rawSections = sectionsFor(files);
  const sections = finding?.reason === "zipArchive" ? rawSections.filter((section) => section.kind !== "xml") : rawSections;
  const extraTools = extraToolsFor(finding);
  const open = () => handOff(files);

  return (
    <div className="animate-in duration-300 fade-in-0 slide-in-from-bottom-2">
      <div className="grid items-center gap-6 rounded-2xl border bg-card p-5 transition-shadow group-data-dragging/drop:shadow-[inset_0_0_0_2px_var(--foreground)] sm:grid-cols-[auto_minmax(0,1fr)] sm:p-6 @5xl/main:grid-cols-[auto_minmax(0,1fr)_22rem]">
        <Thumb file={first} />
        <div className="min-w-0">
          <h1 className="truncate text-[1.375rem] font-semibold tracking-[-0.03em] sm:text-[1.75rem]">
            {first.name}
            {files.length > 1 && <span className="text-muted-foreground">{t.more(files.length - 1)}</span>}
          </h1>
          <p className="mt-1 text-muted-foreground tabular-nums">{detailLine(size, diagnosis, t.facts)}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <FileInputTrigger className="inline-flex h-9 items-center gap-2 rounded-md border bg-background px-4 text-sm font-medium transition-colors hover:bg-accent">
              <UploadIcon aria-hidden className="size-4" />
              {t.change}
            </FileInputTrigger>
            <button
              type="button"
              onClick={onClear}
              className="inline-flex h-9 items-center gap-2 rounded-md border bg-background px-4 text-sm font-medium transition-colors hover:bg-accent"
            >
              <XIcon aria-hidden className="size-4" />
              {t.remove}
            </button>
          </div>
        </div>
        {finding && <Suggestion id={finding.id} text={findingText(finding, size, t.suggest)} onOpen={open} />}
      </div>
      <Ask files={files} className="mt-4 max-w-none" />
      {sections.length === 0 && extraTools.length === 0 ? (
        <p className="mt-10 px-2 text-muted-foreground">{t.unknown}</p>
      ) : (
        <>
          {extraTools.length > 0 && (
            <section className="px-2 pt-8 sm:px-4">
              <h2 className="mb-3.5 flex items-baseline gap-2.5 text-[17px] font-semibold tracking-[-0.01em]">
                {t.forFile[files.length === 1 ? 0 : 1]}
                <span className="text-sm font-normal text-muted-foreground tabular-nums">{extraTools.length}</span>
              </h2>
              <ToolList tools={extraTools} grow onOpen={open} />
            </section>
          )}
          {sections.map((section) => (
            <section key={section.kind} className="px-2 pt-8 sm:px-4">
              <h2 className="mb-3.5 flex items-baseline gap-2.5 text-[17px] font-semibold tracking-[-0.01em]">
                {t.forKind[section.kind][section.count === 1 ? 0 : 1]}
                <span className="text-sm font-normal text-muted-foreground tabular-nums">{section.tools.length}</span>
              </h2>
              <ToolList tools={section.tools} grow onOpen={open} />
            </section>
          ))}
        </>
      )}
    </div>
  );
}

function iconForFile(file: File): IconComponent {
  const ext = extensionOf(file.name);
  if (ext === "zip") return FolderArchiveIcon;
  if (ext === "xlsx" || ext === "csv" || ext === "tsv") return FileSpreadsheetIcon;
  if (ext === "md" || ext === "markdown" || ext === "tex" || ext === "docx" || ext === "srt" || ext === "vtt") return FileTextIcon;
  if (ext === "sqlite" || ext === "db" || ext === "sqlite3") return DatabaseIcon;
  if (ext === "geojson" || ext === "gpx" || ext === "kml") return MapIcon;
  if (ext === "sql" || ext === "json" || ext === "yaml" || ext === "yml" || ext === "toml") return FileCodeIcon;
  return kindsOf([file]).map((kind) => kindIcons[kind])[0] ?? FileIcon;
}

function Thumb({ file }: { file: File }) {
  const showable = isKind(file, "image") && !["heic", "heif"].includes(extensionOf(file.name));
  const url = useObjectUrl(showable ? file : null);
  const Icon = iconForFile(file);
  return (
    <span className="grid h-24 w-20 shrink-0 place-items-center overflow-hidden rounded-lg border bg-background shadow-[0_10px_24px_-12px_oklch(0_0_0/30%)] max-sm:hidden">
      {url ? <img src={url} alt="" className="size-full object-cover" /> : <Icon aria-hidden className="size-8 text-muted-foreground" />}
    </span>
  );
}

function Suggestion({ id, text, onOpen }: { id: ToolId; text: string; onOpen: () => void }) {
  const lang = useLang();
  const messages = useMessages();
  const tool: ToolInfo = toolById(id);
  return (
    <div className="flex flex-col items-start gap-3 self-stretch rounded-2xl border bg-card p-5 sm:col-span-full @5xl/main:col-span-1">
      <p className="text-[12.5px] font-medium text-muted-foreground">
        {messages.home.suggestion}
      </p>
      <p className="text-pretty">{text}</p>
      <Link
        to={toolHref(tool, lang)}
        onClick={onOpen}
        className="inline-flex h-10 items-center gap-2 rounded-md bg-foreground px-4.5 font-medium text-background transition-opacity hover:opacity-90"
      >
        <ToolIcon tool={tool} className="size-4" />
        {messages.tools[id].name}
      </Link>
    </div>
  );
}
