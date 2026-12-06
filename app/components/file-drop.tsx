import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { FileMusicIcon, FileUpIcon, FileVideoCameraIcon, ImageUpIcon, PlusIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { buttonVariants } from "~/components/ui/button";
import { fileAccept, type FileKind, kindsOf } from "~/lib/file-kinds";
import { handOff, hasFiles, takeAllFiles, takeFiles } from "~/lib/handoff";
import { homePath, type Lang } from "~/lib/paths";

type DropKind = FileKind | "media" | "any";

function kindsFor(kind: DropKind): FileKind[] | undefined {
  if (kind === "any") return undefined;
  return kind === "media" ? ["audio", "video"] : [kind];
}

const icons = {
  pdf: FileUpIcon,
  image: ImageUpIcon,
  xml: FileUpIcon,
  video: FileVideoCameraIcon,
  audio: FileMusicIcon,
  media: FileVideoCameraIcon,
  any: FileUpIcon,
};

type Count = "one" | "many";

const texts: Record<
  Lang,
  {
    title: Record<DropKind, Record<Count, string>>;
    paste: Record<Count, string>;
    choose: Record<Count, string>;
    more: Record<Count, string>;
    drop: string;
    wrong: Record<Exclude<DropKind, "any">, string>;
    elsewhere: string;
    added: (count: number) => string;
  }
> = {
  es: {
    title: {
      pdf: { one: "Arrastra tu PDF aquí", many: "Arrastra tus PDF aquí" },
      image: { one: "Arrastra tu imagen aquí", many: "Arrastra tus imágenes aquí" },
      xml: { one: "Arrastra tu factura XML aquí", many: "Arrastra tus facturas XML aquí" },
      video: { one: "Arrastra tu video aquí", many: "Arrastra tus videos aquí" },
      audio: { one: "Arrastra tu audio aquí", many: "Arrastra tus audios aquí" },
      media: { one: "Arrastra tu audio o video aquí", many: "Arrastra tus audios o videos aquí" },
      any: { one: "Arrastra tu archivo aquí", many: "Arrastra tus archivos aquí" },
    },
    paste: { one: "También puedes pegarla.", many: "También puedes pegarlas." },
    choose: { one: "Elegir archivo", many: "Elegir archivos" },
    more: { one: "Elegir otro", many: "Agregar más" },
    drop: "Suelta los archivos para agregarlos",
    wrong: {
      pdf: "Ese archivo no es un PDF.",
      image: "Ese archivo no es una imagen que podamos abrir.",
      xml: "Ese archivo no es un XML ni un ZIP.",
      video: "Ese archivo no es un video.",
      audio: "Ese archivo no es un audio.",
      media: "Ese archivo no es un audio ni un video.",
    },
    elsewhere: "Abrirlo en otra herramienta",
    added: (count) => (count === 1 ? "Se agregó 1 archivo." : `Se agregaron ${count} archivos.`),
  },
  pt: {
    title: {
      pdf: { one: "Arraste seu PDF para cá", many: "Arraste seus PDFs para cá" },
      image: { one: "Arraste sua imagem para cá", many: "Arraste suas imagens para cá" },
      xml: { one: "Arraste sua fatura XML para cá", many: "Arraste suas faturas XML para cá" },
      video: { one: "Arraste seu vídeo para cá", many: "Arraste seus vídeos para cá" },
      audio: { one: "Arraste seu áudio para cá", many: "Arraste seus áudios para cá" },
      media: { one: "Arraste seu áudio ou vídeo para cá", many: "Arraste seus áudios ou vídeos para cá" },
      any: { one: "Arraste seu arquivo para cá", many: "Arraste seus arquivos para cá" },
    },
    paste: { one: "Você também pode colar.", many: "Você também pode colar." },
    choose: { one: "Escolher arquivo", many: "Escolher arquivos" },
    more: { one: "Escolher outro", many: "Adicionar mais" },
    drop: "Solte os arquivos para adicionar",
    wrong: {
      pdf: "Esse arquivo não é um PDF.",
      image: "Esse arquivo não é uma imagem que conseguimos abrir.",
      xml: "Esse arquivo não é um XML nem um ZIP.",
      video: "Esse arquivo não é um vídeo.",
      audio: "Esse arquivo não é um áudio.",
      media: "Esse arquivo não é um áudio nem um vídeo.",
    },
    elsewhere: "Abrir em outra ferramenta",
    added: (count) => (count === 1 ? "1 arquivo adicionado." : `${count} arquivos adicionados.`),
  },
  en: {
    title: {
      pdf: { one: "Drop your PDF here", many: "Drop your PDFs here" },
      image: { one: "Drop your image here", many: "Drop your images here" },
      xml: { one: "Drop your XML invoice here", many: "Drop your XML invoices here" },
      video: { one: "Drop your video here", many: "Drop your videos here" },
      audio: { one: "Drop your audio file here", many: "Drop your audio files here" },
      media: { one: "Drop your audio or video here", many: "Drop your audio or video files here" },
      any: { one: "Drop your file here", many: "Drop your files here" },
    },
    paste: { one: "You can also paste it.", many: "You can also paste them." },
    choose: { one: "Choose a file", many: "Choose files" },
    more: { one: "Choose another", many: "Add more" },
    drop: "Drop the files to add them",
    wrong: {
      pdf: "That file is not a PDF.",
      image: "That file is not an image we can open.",
      xml: "That file is not an XML or ZIP file.",
      video: "That file is not a video.",
      audio: "That file is not an audio file.",
      media: "That file is not an audio or video file.",
    },
    elsewhere: "Open it in another tool",
    added: (count) => (count === 1 ? "1 file added." : `${count} files added.`),
  },
};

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
  const t = texts[lang];
  const count: Count = multiple ? "many" : "one";
  const [rejected, setRejected] = useState<File[]>([]);
  const [receiving, setReceiving] = useState(() => !compact && hasFiles(kindsFor(kind)));
  const navigate = useNavigate();
  const receive = useRef(onFiles);
  receive.current = onFiles;
  const pasteTarget = kind === "image" ? "document" : undefined;
  const Icon = icons[kind];
  const openable = kindsOf(rejected).length > 0;

  useEffect(() => {
    if (compact) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const kinds = kindsFor(kind);
      const files = kinds ? takeFiles(kinds, multiple) : takeAllFiles().slice(0, multiple ? undefined : 1);
      setReceiving(false);
      if (files.length > 0) receive.current(files);
    });
    return () => {
      cancelled = true;
    };
  }, [compact, kind, multiple]);

  if (receiving) return null;

  return (
    <FileInput
      className={cn(compact && "grid justify-items-end")}
      accept={kindsFor(kind)?.map((each) => fileAccept[each]).join(",")}
      multiple={multiple}
      value={[]}
      onValueChange={(files) => {
        if (files.length === 0) return;
        setRejected([]);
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
            className="pointer-events-none fixed inset-3 z-50 hidden place-items-center rounded-xl border-2 border-dashed border-foreground/20 bg-background/90 text-lg font-medium group-data-dragging:grid"
          >
            {t.drop}
          </div>
        </FileInputDropzone>
      ) : (
        <FileInputDropzone
          target="document"
          pasteTarget={pasteTarget}
          className="grid justify-items-center gap-5 rounded-xl border border-dashed border-input bg-card px-6 py-14 text-center transition-colors data-dragging:border-foreground/30 data-dragging:bg-accent data-drag-reject:border-destructive/60"
        >
          <Icon className="size-8 stroke-[1.5] text-muted-foreground" />
          <div className="grid gap-1">
            <p className="text-[17px] font-medium text-balance">{t.title[kind][count]}</p>
            {kind === "image" && <p className="text-sm text-muted-foreground">{t.paste[count]}</p>}
          </div>
          <FileInputTrigger className={cn(buttonVariants({ size: "lg" }))}>{t.choose[count]}</FileInputTrigger>
        </FileInputDropzone>
      )}
      {rejected.length > 0 && kind !== "any" && (
        <p role="alert" className={cn("mt-3 text-sm text-destructive", compact && "text-right")}>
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
