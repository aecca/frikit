import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { FileUpIcon } from "lucide-react";
import { buttonVariants } from "~/components/ui/button";
import type { Lang } from "~/lib/paths";

const texts = {
  es: { open: "Abrir archivo", drop: "Suelta el archivo para abrirlo", opened: (name: string) => `Se abrió ${name}.` },
  pt: { open: "Abrir arquivo", drop: "Solte o arquivo para abrir", opened: (name: string) => `${name} foi aberto.` },
  en: { open: "Open file", drop: "Drop the file to open it", opened: (name: string) => `${name} is open.` },
};

export function OpenFile({
  lang,
  accept,
  onFile,
  onReject,
  className,
}: {
  lang: Lang;
  accept?: string;
  onFile: (file: File) => void;
  onReject?: () => void;
  className?: string;
}) {
  const t = texts[lang];
  return (
    <FileInput
      className={className}
      accept={accept}
      value={[]}
      onValueChange={(files) => files[0] && onFile(files[0])}
      onReject={() => onReject?.()}
      announcement={(change) => (change.added[0] ? t.opened(change.added[0].name) : null)}
    >
      <FileInputDropzone target="document" className="group">
        <FileInputTrigger className={cn(buttonVariants({ variant: "outline" }))}>
          <FileUpIcon />
          {t.open}
        </FileInputTrigger>
        <div
          aria-hidden
          className="pointer-events-none fixed inset-3 z-50 hidden place-items-center rounded-xl border-2 border-dashed border-foreground/20 bg-background/90 text-lg font-medium group-data-dragging:grid"
        >
          {t.drop}
        </div>
      </FileInputDropzone>
    </FileInput>
  );
}
