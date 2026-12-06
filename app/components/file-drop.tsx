import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { FileUpIcon, PlusIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { useNavigate } from "react-router";
import { Art, type ArtId } from "~/components/art";
import { buttonVariants } from "~/components/ui/button-variants";
import { useMessages } from "~/i18n/context";
import { fileAccept, type FileKind, kindsOf } from "~/lib/file-kinds";
import { handOff, hasFiles, takeAllFiles, takeFiles } from "~/lib/handoff";
import { homePath, type Lang } from "~/lib/paths";
import { cheer } from "~/lib/pet";

type DropKind = FileKind | "media" | "any";

function kindsFor(kind: DropKind): FileKind[] | undefined {
  if (kind === "any") return undefined;
  return kind === "media" ? ["audio", "video"] : [kind];
}

const arts: Partial<Record<DropKind, ArtId>> = {
  pdf: "pdf",
  image: "images",
  video: "media",
  audio: "media",
  media: "media",
};

type Count = "one" | "many";

export function FileDrop({
  lang,
  kind,
  multiple = false,
  compact = false,
  onFiles,
}: {
  lang: Lang;
  kind: DropKind;
  multiple?: boolean;
  compact?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const t = useMessages().components.fileDrop;
  const count: Count = multiple ? "many" : "one";
  const [rejected, setRejected] = useState<File[]>([]);
  const [receiving, setReceiving] = useState(() => !compact && hasFiles(kindsFor(kind)));
  const navigate = useNavigate();
  const receive = useEffectEvent(onFiles);
  const pasteTarget = kind === "image" ? "document" : undefined;
  const art = arts[kind];
  const openable = kindsOf(rejected).length > 0;

  useEffect(() => {
    if (compact) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const kinds = kindsFor(kind);
      const files = kinds ? takeFiles(kinds, multiple) : takeAllFiles().slice(0, multiple ? undefined : 1);
      setReceiving(false);
      if (files.length === 0) return;
      cheer();
      receive(files);
    });
    return () => {
      cancelled = true;
    };
  }, [compact, kind, multiple]);

  if (receiving) return null;

  return (
    <FileInput
      className={cn(compact ? "grid justify-items-end" : "flex flex-1 flex-col items-center justify-center py-4")}
      accept={kindsFor(kind)?.map((each) => fileAccept[each]).join(",")}
      multiple={multiple}
      value={[]}
      onValueChange={(files) => {
        if (files.length === 0) return;
        setRejected([]);
        cheer();
        onFiles([...files]);
      }}
      onReject={(files) => setRejected(files.map((rejection) => rejection.file))}
      announcement={(change) => (change.added.length > 0 ? t.added(change.added.length) : null)}
    >
      {compact ? (
        <FileInputDropzone target="document" pasteTarget={pasteTarget} className="group w-fit">
          <FileInputTrigger className={cn(buttonVariants({ variant: "outline" }))}>
            {multiple && <PlusIcon />}
            {t.more[count]}
          </FileInputTrigger>
          <div
            aria-hidden
            className="pointer-events-none fixed inset-3 z-50 hidden place-items-center rounded-xl border-2 border-dashed border-foreground/20 bg-background/90 text-lg font-medium group-data-dragging:grid group-data-dragging:animate-in group-data-dragging:fade-in group-data-dragging:zoom-in-[0.98] group-data-dragging:duration-150 motion-reduce:animate-none"
          >
            {t.drop}
          </div>
        </FileInputDropzone>
      ) : (
        <FileInputDropzone
          target="document"
          pasteTarget={pasteTarget}
          className="group grid w-full max-w-lg justify-items-center gap-5 rounded-2xl border bg-card px-6 py-12 text-center shadow-[0_1px_2px_oklch(0_0_0/4%)] transition-[border-color,background-color,scale] duration-200 animate-in fade-in slide-in-from-bottom-2 data-dragging:scale-[1.01] data-dragging:border-foreground/30 data-dragging:bg-accent data-drag-reject:border-destructive/60 motion-reduce:animate-none motion-reduce:transition-none"
        >
          {art ? (
            <Art id={art} className="-mt-4 -mb-1 w-44" />
          ) : (
            <span className="grid size-12 place-items-center rounded-xl border bg-background transition-transform duration-200 ease-out group-data-dragging:-translate-y-1 group-data-dragging:scale-110 motion-reduce:transition-none">
              <FileUpIcon className="size-6 stroke-[1.5] text-muted-foreground" />
            </span>
          )}
          <div className="grid gap-1">
            <p className="text-lg font-semibold tracking-[-0.01em] text-balance">{t.title[kind][count]}</p>
            {kind === "image" && <p className="text-sm text-muted-foreground">{t.paste[count]}</p>}
          </div>
          <FileInputTrigger className={cn(buttonVariants({ size: "lg" }))}>{t.choose[count]}</FileInputTrigger>
        </FileInputDropzone>
      )}
      {rejected.length > 0 && kind !== "any" && (
        <p role="alert" className={cn("mt-3 text-sm text-destructive", compact ? "text-right" : "max-w-lg text-center")}>
          {t.wrong[kind]}
          {openable && (
            <>
              {" "}
              <button
                type="button"
                onClick={() => {
                  handOff(rejected);
                  navigate(homePath(lang));
                }}
                className="text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
              >
                {t.elsewhere}
              </button>
            </>
          )}
        </p>
      )}
    </FileInput>
  );
}
