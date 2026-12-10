import { cn } from "cn";
import { createContext, use, useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronRightIcon } from "~/components/icons";

export function WorkspaceEmpty({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-1 flex-col p-(--gutter)", className)} {...props} />;
}

const entrance = 300;
let openWorkspaces = 0;
let enteredAt = Number.NEGATIVE_INFINITY;

function entranceOffset() {
  const now = performance.now();
  if (openWorkspaces === 0) enteredAt = now;
  const elapsed = now - enteredAt;
  return elapsed < entrance ? elapsed : null;
}

export function Workspace({ className, style, ...props }: ComponentProps<"div">) {
  const [offset] = useState(entranceOffset);

  useEffect(() => {
    openWorkspaces += 1;
    return () => {
      openWorkspaces -= 1;
    };
  }, []);

  return (
    <div
      data-workspace=""
      className={cn(
        "grid flex-1 @2xl/main:grid-cols-[minmax(0,1fr)_19rem] @5xl/main:grid-cols-[minmax(0,1fr)_21rem]",
        offset !== null && "animate-in duration-300 ease-out fade-in slide-in-from-bottom-1.5 motion-reduce:animate-none",
        className,
      )}
      style={offset ? { animationDelay: `${-offset}ms`, ...style } : style}
      {...props}
    />
  );
}

export function Canvas({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-3 bg-muted/50 px-(--gutter) py-4 [--stage-h:calc(100dvh-12rem)] has-[[data-strip]]:[--stage-h:calc(100dvh-18rem)] md:[--stage-h:calc(100dvh-9.75rem+var(--bar-room,0rem))] md:has-[[data-strip]]:[--stage-h:calc(100dvh-15.75rem+var(--bar-room,0rem))]",
        className,
      )}
      {...props}
    />
  );
}

export const CanvasBarSlot = createContext<HTMLElement | null>(null);

export function CanvasBar({ title, meta, children }: { title: ReactNode; meta?: ReactNode; children?: ReactNode }) {
  const slot = use(CanvasBarSlot);
  if (slot) {
    return createPortal(
      <div data-canvas-bar="" className="flex min-h-8 min-w-0 flex-1 items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 text-sm @max-4xl/main:grid @max-4xl/main:gap-0">
          <ChevronRightIcon aria-hidden className="size-3.5 shrink-0 text-foreground/30 @max-4xl/main:hidden" />
          <p className="max-w-[60%] shrink-0 truncate @max-4xl/main:max-w-full">{title}</p>
          {meta && <p className="min-w-0 shrink-[4] truncate text-[13px] text-muted-foreground tabular-nums">{meta}</p>}
        </div>
        {children && <div className="flex shrink-0 items-center gap-1">{children}</div>}
      </div>,
      slot,
    );
  }
  return (
    <div data-canvas-bar="" className="flex min-h-9 items-center gap-3">
      <div className="grid min-w-0 flex-1 text-sm">
        <p className="truncate font-medium">{title}</p>
        {meta && <p className="truncate text-[13px] text-muted-foreground tabular-nums">{meta}</p>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-1">{children}</div>}
    </div>
  );
}

export function Panel({ className, children, ...props }: ComponentProps<"aside">) {
  return (
    <aside
      className={cn(
        "min-w-0 animate-in border-t duration-300 ease-out fade-in motion-reduce:animate-none @2xl/main:border-t-0 @2xl/main:border-l",
        className,
      )}
      {...props}
    >
      <div className="grid content-start gap-6 px-(--gutter) pt-4 pb-(--gutter) @2xl/main:sticky @2xl/main:top-2">{children}</div>
    </aside>
  );
}

export function PanelGroup({
  label,
  labelId,
  value,
  children,
}: {
  label: ReactNode;
  labelId?: string;
  value?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid gap-2.5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span id={labelId} className="font-medium">
          {label}
        </span>
        {value !== undefined && <span className="text-muted-foreground tabular-nums">{value}</span>}
      </div>
      {children}
    </div>
  );
}

export function PanelResult({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("grid gap-3 border-t pt-5", className)} {...props} />;
}

export function CanvasProblem({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="grid place-content-center justify-items-center gap-3 py-16 text-center [&>svg]:size-8 [&>svg]:stroke-[1.5] [&>svg]:text-muted-foreground">
      {icon}
      <p className="max-w-sm text-sm text-pretty text-destructive">{children}</p>
    </div>
  );
}
