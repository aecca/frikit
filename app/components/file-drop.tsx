import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { type CSSProperties, type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { useNavigate } from "react-router";
import { Art, type ArtId } from "~/components/art";
import { FileUpIcon, LockKeyholeIcon, PlusIcon } from "~/components/icons";
import { SampleButton } from "~/components/sample-button";
import { useToolPage } from "~/components/tool-host";
import { buttonVariants } from "~/components/ui/button-variants";
import { useMessages } from "~/i18n/context";
import { useEntrance } from "~/lib/entrance";
import { fileAccept, type FileKind, kindsOf } from "~/lib/file-kinds";
import { handOff, hasFiles, takeAllFiles, takeFiles } from "~/lib/handoff";
import { homePath, type Lang } from "~/lib/paths";
import { cheer, followPointer } from "~/lib/pet";
import { toolById } from "~/lib/registry";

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

const step = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

export function DropStage({
  title,
  hint,
  choose,
  art,
  pasteTarget,
  extra,
  onSample,
  sampleKinds,
}: {
  title: string;
  hint?: string;
  choose: string;
  art?: ArtId;
  pasteTarget?: "document";
  extra?: ReactNode;
  onSample?: (files: File[]) => void;
  sampleKinds?: readonly FileKind[];
}) {
  const trust = useMessages().app.trust.body;
  const page = useToolPage();
  const enters = useEntrance();
  const shown = art ?? (page.id ? toolById(page.id).category : undefined);
  return (
    <FileInputDropzone
      target="document"
      pasteTarget={pasteTarget}
      onPointerMove={followPointer}
      className="group relative flex flex-1 flex-col items-center justify-center rounded-2xl border border-transparent bg-muted/55 px-6 py-10 text-center transition-[border-color,background-color] duration-200 data-dragging:border-dashed data-dragging:border-foreground/35 data-dragging:bg-muted data-drag-reject:border-destructive/60 motion-reduce:transition-none"
    >
      {shown ? (
        <Art
          id={shown}
          className="rise w-28 transition-[scale] duration-300 ease-out group-data-dragging:scale-[1.04] motion-reduce:transition-none"
        />
      ) : (
        <FileUpIcon className="rise size-8 text-foreground/40" />
      )}
      <p style={step(60)} className={cn(enters && "rise", "mt-4 text-[19px] leading-snug font-medium tracking-[-0.015em] text-balance")}>
        {title}
      </p>
      {hint && (
        <p style={step(90)} className={cn(enters && "rise", "mt-1 text-[14px] text-pretty text-muted-foreground")}>
          {hint}
        </p>
      )}
      <div style={step(120)} className={cn(enters && "rise", "mt-6 flex flex-wrap justify-center gap-2")}>
        <FileInputTrigger className={buttonVariants({ size: "lg" })}>{choose}</FileInputTrigger>
        {extra}
        {onSample && <SampleButton kinds={sampleKinds} onFiles={onSample} />}
      </div>
      <p style={step(170)} className={cn(enters && "rise", "mt-8 flex items-center gap-1.5 text-[12.5px] text-muted-foreground")}>
        <LockKeyholeIcon aria-hidden className="size-3.5" />
        {trust}
      </p>
    </FileInputDropzone>
  );
}

export function FileDrop({
  lang,
  kind,
  multiple = false,
  compact = false,
  sample = true,
  onFiles,
}: {
  lang: Lang;
  kind: DropKind;
  multiple?: boolean;
  compact?: boolean;
  sample?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const t = useMessages().components.fileDrop;
  const count: Count = multiple ? "many" : "one";
  const [rejected, setRejected] = useState<File[]>([]);
  const [receiving, setReceiving] = useState(() => !compact && hasFiles(kindsFor(kind)));
  const navigate = useNavigate();
  const receive = useEffectEvent(onFiles);
  const pasteTarget = kind === "image" ? "document" : undefined;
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

  function take(files: File[]) {
    setRejected([]);
    cheer();
    onFiles(files);
  }

  return (
    <FileInput
      className={cn(compact ? "grid justify-items-end" : "flex flex-1 flex-col")}
      accept={kindsFor(kind)?.map((each) => fileAccept[each]).join(",")}
      multiple={multiple}
      value={[]}
      onValueChange={(files) => {
        if (files.length > 0) take([...files]);
      }}
      onReject={(files) => setRejected(files.map((rejection) => rejection.file))}
      announcement={(change) => (change.added.length > 0 ? t.added(change.added.length) : null)}
    >
      {compact ? (
        <SwapZone multiple={multiple} pasteTarget={pasteTarget} />
      ) : (
        <DropStage
          title={t.title[kind][count]}
          hint={kind === "image" ? t.paste[count] : undefined}
          choose={t.choose[count]}
          art={arts[kind]}
          pasteTarget={pasteTarget}
          onSample={sample ? take : undefined}
          sampleKinds={kindsFor(kind)}
        />
      )}
      {rejected.length > 0 && kind !== "any" && (
        <p role="alert" className={cn("mt-3 text-sm text-destructive", compact ? "text-right" : "self-center text-center")}>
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

function SwapZone({ multiple, pasteTarget }: { multiple: boolean; pasteTarget?: "document" }) {
  const t = useMessages().components.fileDrop;
  return (
    <FileInputDropzone target="document" pasteTarget={pasteTarget} className="group w-fit">
      <FileInputTrigger className={cn(buttonVariants({ variant: "outline" }))}>
        {multiple && <PlusIcon />}
        {t.more[multiple ? "many" : "one"]}
      </FileInputTrigger>
      <div
        aria-hidden
        className="pointer-events-none fixed inset-3 z-50 hidden place-items-center rounded-xl border-2 border-dashed border-foreground/20 bg-background/90 text-lg font-medium group-data-dragging:grid group-data-dragging:animate-in group-data-dragging:fade-in group-data-dragging:zoom-in-[0.98] group-data-dragging:duration-150 motion-reduce:animate-none"
      >
        {t.drop}
      </div>
    </FileInputDropzone>
  );
}

export function FileSwap({ accept, onFiles, onReject }: { accept: string; onFiles: (files: File[]) => void; onReject?: () => void }) {
  const t = useMessages().components.fileDrop;
  return (
    <FileInput
      className="grid justify-items-end"
      accept={accept}
      value={[]}
      onValueChange={(files) => {
        if (files.length > 0) onFiles([...files]);
      }}
      onReject={onReject}
      announcement={(change) => (change.added.length > 0 ? t.added(change.added.length) : null)}
    >
      <SwapZone multiple={false} />
    </FileInput>
  );
}
