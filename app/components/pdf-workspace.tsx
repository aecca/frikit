import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";
import { FileDrop } from "~/components/file-drop";
import { FileWarningIcon } from "~/components/icons";
import { PageThumbnail, type PdfPages } from "~/components/pdf-pages";
import { Working } from "~/components/working";
import { Canvas, CanvasBar, CanvasProblem, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { useFitGrid, useJoinedRef } from "~/lib/fit-grid";
import { useSlow } from "~/lib/paint";
import type { Lang } from "~/lib/paths";
import type { PdfProblem } from "~/lib/pdf-problems";

export function CanvasPageGrid({
  className,
  style,
  aspect = 3 / 4,
  compact = false,
  ref,
  children,
  ...props
}: ComponentProps<"ul"> & { aspect?: number; compact?: boolean }) {
  const fit = useFitGrid({ aspect });
  const listRef = useJoinedRef<HTMLUListElement>(fit.listRef, ref);
  return (
    <ul
      ref={listRef}
      className={cn(
        "relative grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-x-4 gap-y-5 select-none @5xl/main:grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] [&>li]:animate-in [&>li]:fill-mode-both [&>li]:duration-300 [&>li]:ease-out [&>li]:fade-in [&>li]:slide-in-from-bottom-1.5 [&>li]:[animation-delay:calc(min(sibling-index(),24)*25ms)] motion-reduce:[&>li]:animate-none",
        className,
      )}
      style={{ ...fit.style, ...style }}
      {...props}
    >
      {children}
      <li
        ref={fit.probeRef}
        aria-hidden
        className={cn("pointer-events-none invisible absolute top-0 left-0 h-(--stage-h) w-px", compact && "@max-2xl/main:h-72")}
      />
    </ul>
  );
}

export function PageSkeletons({ count, narrowRow = false, aspect = 3 / 4 }: { count: number; narrowRow?: boolean; aspect?: number }) {
  return (
    <CanvasPageGrid aria-busy aspect={aspect} compact={narrowRow}>
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className={narrowRow && index > 1 ? "hidden @2xl/main:block" : undefined}>
          <div className="animate-pulse rounded-sm bg-muted motion-reduce:animate-none" style={{ aspectRatio: aspect }} />
        </li>
      ))}
    </CanvasPageGrid>
  );
}

export function WorkingOver({ working, className, children }: { working: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={cn("relative", working && "min-h-64", className)}>
      {children}
      {working && (
        <div className="absolute inset-0 z-10 animate-in rounded-lg bg-background/80 backdrop-blur-sm duration-200 fade-in motion-reduce:animate-none">
          <div className="grid h-[min(100%,var(--stage-h))] place-items-center">{working}</div>
        </div>
      )}
    </div>
  );
}

export function CanvasPages({ pages, limit, narrowRow = false }: { pages: PdfPages; limit?: number; narrowRow?: boolean }) {
  const shown = Array.from({ length: Math.min(pages.sizes.length, limit ?? pages.sizes.length) }, (_, index) => index + 1);
  return (
    <CanvasPageGrid aspect={pages.aspect} compact={narrowRow}>
      {shown.map((page) => (
        <li key={page} className={narrowRow && page > 2 ? "hidden content-start gap-1.5 @2xl/main:grid" : "grid content-start gap-1.5"}>
          <PageThumbnail pages={pages} index={page - 1} />
          <span className="text-center text-[13px] text-muted-foreground tabular-nums">{page}</span>
        </li>
      ))}
    </CanvasPageGrid>
  );
}

function ReadingPages() {
  const reading = useMessages().components.pdfWorkspace.reading;
  const late = useSlow(true);
  return (
    <WorkingOver working={late && <Working title={reading} />}>
      <PageSkeletons count={6} />
    </WorkingOver>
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
        {problem ? <CanvasProblem icon={<FileWarningIcon />}>{messages.pdfProblems[problem]}</CanvasProblem> : <ReadingPages />}
      </Canvas>
    </Workspace>
  );
}
