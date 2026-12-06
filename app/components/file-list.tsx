import type { ReactNode } from "react";

export function FileList({ children }: { children: ReactNode }) {
  return <ul className="divide-y">{children}</ul>;
}

export function FileRow({
  icon,
  preview,
  name,
  meta,
  children,
}: {
  icon?: ReactNode;
  preview?: string;
  name: string;
  meta?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 py-3">
      {preview ? (
        <img src={preview} alt="" className="size-11 shrink-0 rounded-md bg-muted object-cover" />
      ) : (
        <span className="shrink-0 text-muted-foreground [&_svg]:size-5">{icon}</span>
      )}
      <div className="min-w-0 flex-1 [contain:inline-size]">
        <p className="truncate font-medium" title={name}>
          {name}
        </p>
        {meta && <div className="mt-0.5 text-[13px] text-muted-foreground tabular-nums">{meta}</div>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-0.5">{children}</div>}
    </li>
  );
}
