import type { ReactNode } from "react";

export function FileList({ children }: { children: ReactNode }) {
  return <ul className="divide-y">{children}</ul>;
}

export function FileRow({
  icon,
  preview,
  previewLabel,
  onPreview,
  name,
  meta,
  children,
}: {
  icon?: ReactNode;
  preview?: string;
  previewLabel?: string;
  onPreview?: () => void;
  name: string;
  meta?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 py-3">
      {preview ? (
        onPreview ? (
          <button
            type="button"
            aria-label={previewLabel ?? name}
            onClick={onPreview}
            className="size-11 shrink-0 cursor-zoom-in overflow-hidden rounded-md bg-muted outline-offset-2 transition-[opacity,box-shadow] hover:ring-2 hover:ring-ring/50 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <img src={preview} alt="" className="size-full object-cover" />
          </button>
        ) : (
          <img src={preview} alt="" className="size-11 shrink-0 rounded-md bg-muted object-cover" />
        )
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
