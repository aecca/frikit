import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "cn";
import { FileUpIcon } from "~/components/icons";
import { buttonVariants } from "~/components/ui/button-variants";
import { useMessages } from "~/i18n/context";

export function OpenFile({
  accept,
  onFile,
  onReject,
  className,
}: {
  accept?: string;
  onFile: (file: File) => void;
  onReject?: () => void;
  className?: string;
}) {
  const t = useMessages().components.openFile;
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
