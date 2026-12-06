import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

export function WorkspaceEmpty({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("flex flex-1 flex-col px-5 py-6 sm:px-8", className)} {...props} />;
}

export function Workspace({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "grid flex-1 @2xl/main:grid-cols-[minmax(0,1fr)_19rem] @5xl/main:grid-cols-[minmax(0,1fr)_21rem]",
        className,
      )}
      {...props}
    />
  );
}

export function Canvas({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cn("flex min-w-0 flex-col gap-4 bg-muted/50 p-4 sm:p-5 md:@2xl/main:rounded-bl-2xl", className)}
      {...props}
    />
  );
}

export function CanvasBar({ title, meta, children }: { title: ReactNode; meta?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-9 items-center gap-3">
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
    <aside className={cn("min-w-0 border-t @2xl/main:border-t-0 @2xl/main:border-l", className)} {...props}>
      <div className="grid content-start gap-6 p-5 @2xl/main:sticky @2xl/main:top-2">{children}</div>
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
