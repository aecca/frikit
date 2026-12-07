import { cn } from "cn";
import type { ComponentProps } from "react";
import { FileDrop } from "~/components/file-drop";
import { FileWarningIcon } from "~/components/icons";
import { PageThumbnail, type PdfPages } from "~/components/pdf-pages";
import { Canvas, CanvasBar, CanvasProblem, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import type { PdfProblem } from "~/lib/pdf-problems";

export function CanvasPageGrid({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      className={cn(
        "grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-x-4 gap-y-5 select-none @5xl/main:grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] [&>li]:animate-in [&>li]:fill-mode-both [&>li]:duration-300 [&>li]:ease-out [&>li]:fade-in [&>li]:slide-in-from-bottom-1.5 [&>li]:[animation-delay:calc(min(sibling-index(),24)*25ms)] motion-reduce:[&>li]:animate-none",
        className,
      )}
      {...props}
    />
  );
}

export function CanvasPages({ pages, limit, narrowRow = false }: { pages: PdfPages; limit?: number; narrowRow?: boolean }) {
  const shown = Array.from({ length: Math.min(pages.sizes.length, limit ?? pages.sizes.length) }, (_, index) => index + 1);
  return (
    <CanvasPageGrid>
      {shown.map((page) => (
        <li
          key={page}
          className={cn(
            "animate-in fill-mode-both duration-300 ease-out fade-in slide-in-from-bottom-1 [animation-delay:calc(min(sibling-index(),16)*30ms)] motion-reduce:animate-none",
            narrowRow && page > 2 ? "hidden content-start gap-1.5 @2xl/main:grid" : "grid content-start gap-1.5",
          )}
        >
          <PageThumbnail pages={pages} index={page - 1} />
          <span className="text-center text-[13px] text-muted-foreground tabular-nums">{page}</span>
        </li>
      ))}
    </CanvasPageGrid>
  );
}

export function PdfLoading({
  lang,
  file,
  problem,
  multiple,
  onFiles,
}: {
  lang: Lang;
  file: File;
  problem?: PdfProblem;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const messages = useMessages();
  return (
    <Workspace>
      <Canvas className="@2xl/main:col-span-2">
        <CanvasBar title={file.name} meta={problem ? undefined : messages.components.pdfWorkspace.reading}>
          <FileDrop lang={lang} kind="pdf" compact multiple={multiple} onFiles={onFiles} />
        </CanvasBar>
        {problem ? (
          <CanvasProblem icon={<FileWarningIcon />}>{messages.pdfProblems[problem]}</CanvasProblem>
        ) : (
          <CanvasPageGrid aria-busy>
            {Array.from({ length: 6 }, (_, index) => (
              <li key={index} className="aspect-[3/4] animate-pulse rounded-sm bg-muted" />
            ))}
          </CanvasPageGrid>
        )}
      </Canvas>
    </Workspace>
  );
}
