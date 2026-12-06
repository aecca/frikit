import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import {
  FileCodeIcon,
  FileIcon,
  FileMusicIcon,
  FileTextIcon,
  FileUpIcon,
  FilesIcon,
  FileVideoCameraIcon,
  ImageIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useState, type KeyboardEvent, type Ref } from "react";
import { buttonVariants } from "~/components/ui/button";
import { type FileKind, kindsOf } from "~/lib/file-kinds";
import { formatBytes } from "~/lib/files";
import { ui } from "~/lib/i18n";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";

const kindIcons: Record<FileKind, typeof FileIcon> = {
  pdf: FileTextIcon,
  image: ImageIcon,
  video: FileVideoCameraIcon,
  audio: FileMusicIcon,
  xml: FileCodeIcon,
};

const texts = {
  es: {
    more: (count: number) => ` y ${count} más`,
    remove: (count: number) => (count === 1 ? "Quitar archivo" : "Quitar archivos"),
    added: (count: number) => (count === 1 ? "Se agregó 1 archivo." : `Se agregaron ${count} archivos.`),
  },
  pt: {
    more: (count: number) => ` e mais ${count}`,
    remove: (count: number) => (count === 1 ? "Remover arquivo" : "Remover arquivos"),
    added: (count: number) => (count === 1 ? "1 arquivo adicionado." : `${count} arquivos adicionados.`),
  },
  en: {
    more: (count: number) => ` and ${count} more`,
    remove: (count: number) => (count === 1 ? "Remove file" : "Remove files"),
    added: (count: number) => (count === 1 ? "1 file added." : `${count} files added.`),
  },
} satisfies Record<Lang, unknown>;

function iconFor(files: File[]) {
  const kinds = kindsOf(files);
  if (kinds.length > 1) return FilesIcon;
  return kinds[0] ? kindIcons[kinds[0]] : FileIcon;
}

export function Launcher({
  lang,
  query,
  onQuery,
  files,
  onFiles,
  inputRef,
  onInputKeyDown,
}: {
  lang: Lang;
  query: string;
  onQuery: (query: string) => void;
  files: File[];
  onFiles: (files: File[]) => void;
  inputRef: Ref<HTMLInputElement>;
  onInputKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  const t = ui[lang];
  const own = texts[lang];
  const locale = useNumberLocale(lang);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    setTouch(matchMedia("(pointer: coarse)").matches);
  }, []);

  const KindIcon = iconFor(files);
  const size = files.reduce((total, file) => total + file.size, 0);

  return (
    <FileInput
      multiple
      value={[]}
      onValueChange={(added) => {
        if (added.length > 0) onFiles([...added]);
      }}
      announcement={(change) => (change.added.length > 0 ? own.added(change.added.length) : null)}
    >
      <FileInputDropzone target="document" pasteTarget="document" className="group/drop mt-8 max-w-2xl">
        <div
          className={cn(
            "grid min-h-14 rounded-xl border border-input bg-card shadow-xs transition-[min-height,border-color,background-color] duration-300 ease-out",
            "has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/20",
            "group-data-dragging/drop:min-h-40 group-data-dragging/drop:border-dashed group-data-dragging/drop:border-foreground/30 group-data-dragging/drop:bg-accent",
          )}
        >
          <div className="flex h-14 items-center gap-1 self-start pr-2 transition-opacity duration-200 [grid-area:1/1] group-data-dragging/drop:pointer-events-none group-data-dragging/drop:opacity-0">
            {files.length === 0 ? (
              <>
                <SearchIcon aria-hidden className="ml-4 size-[18px] shrink-0 text-muted-foreground" />
                <input
                  ref={inputRef}
                  type="search"
                  value={query}
                  onChange={(event) => onQuery(event.target.value)}
                  onKeyDown={onInputKeyDown}
                  placeholder={touch ? t.launcherTouch : t.launcher}
                  aria-label={t.search}
                  autoComplete="off"
                  spellCheck={false}
                  className="h-full min-w-0 flex-1 bg-transparent px-3 text-base outline-none placeholder:text-muted-foreground sm:text-[17px] [&::-webkit-search-cancel-button]:appearance-none"
                />
                {query !== "" && (
                  <button
                    type="button"
                    aria-label={t.clearSearch}
                    onClick={() => onQuery("")}
                    className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <XIcon className="size-4" />
                  </button>
                )}
                <FileInputTrigger
                  className={cn(buttonVariants({ variant: "outline", size: "lg" }), "shrink-0 gap-2 max-sm:hidden")}
                >
                  <FileUpIcon />
                  {t.chooseFile}
                </FileInputTrigger>
              </>
            ) : (
              <>
                <KindIcon aria-hidden className="ml-4 size-[18px] shrink-0 text-muted-foreground" />
                <p className="min-w-0 flex-1 truncate px-3 text-base sm:text-[17px]">
                  {files[0].name}
                  {files.length > 1 && <span className="text-muted-foreground">{own.more(files.length - 1)}</span>}
                </p>
                <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{formatBytes(size, locale)}</span>
                <button
                  type="button"
                  aria-label={own.remove(files.length)}
                  onClick={() => onFiles([])}
                  className="ml-1 grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <XIcon className="size-4" />
                </button>
              </>
            )}
          </div>
          <p
            aria-hidden
            className="pointer-events-none flex items-center gap-2.5 place-self-center px-6 text-center text-[17px] font-medium opacity-0 transition-opacity duration-200 [grid-area:1/1] group-data-dragging/drop:opacity-100"
          >
            <FileUpIcon className="size-5 shrink-0 text-muted-foreground" />
            {t.dropToSee}
          </p>
        </div>
      </FileInputDropzone>
      {files.length === 0 && (
        <p className="mt-3 text-sm text-pretty text-muted-foreground sm:hidden">
          {t.orChoose[0]}
          <FileInputTrigger className="text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground">
            {t.orChoose[1]}
          </FileInputTrigger>
          {t.orChoose[2]}
        </p>
      )}
    </FileInput>
  );
}
