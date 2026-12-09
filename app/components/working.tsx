import { cn } from "cn";
import { useMemo, type ReactNode } from "react";
import { LoaderCircleIcon } from "~/components/icons";
import { PetCat } from "~/components/pet-cat";
import { Button } from "~/components/ui/button";
import { useLang, useMessages } from "~/i18n/context";
import { useNumberLocale } from "~/lib/numbers";

function usePercent() {
  const locale = useNumberLocale(useLang());
  return useMemo(() => new Intl.NumberFormat(locale, { style: "percent" }), [locale]);
}

function Bar({ value, label, className }: { value: number; label: string; className?: string }) {
  const percent = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={cn("h-1.5 overflow-hidden rounded-full bg-foreground/8", className)}
    >
      <div className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${percent}%` }} />
    </div>
  );
}

export function Working({
  title,
  detail,
  value,
  onCancel,
  children,
  className,
}: {
  title: string;
  detail?: ReactNode;
  value?: number | null;
  onCancel?: () => void;
  children?: ReactNode;
  className?: string;
}) {
  const t = useMessages().components.jobProgress;
  const percent = usePercent();
  const known = typeof value === "number";
  return (
    <div role="status" className={cn("grid place-content-center justify-items-center gap-4 p-6 text-center animate-in duration-300 fade-in motion-reduce:animate-none", className)}>
      <PetCat mood="working" className="w-20" />
      <div className="grid justify-items-center gap-1">
        <p className="flex items-center gap-2 text-[15px] font-medium text-balance">
          {!known && <LoaderCircleIcon className="size-4 animate-spin text-primary" />}
          {title}
        </p>
        {detail && <p className="text-sm text-muted-foreground tabular-nums">{detail}</p>}
      </div>
      {known && (
        <div className="flex w-60 max-w-full items-center gap-3">
          <Bar value={value} label={title} className="flex-1" />
          <span className="w-10 text-right text-[13px] text-muted-foreground tabular-nums">{percent.format(value)}</span>
        </div>
      )}
      {children}
      {onCancel && (
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t.cancel}
        </Button>
      )}
    </div>
  );
}

export function WorkingButton({ label, value, className }: { label: string; value?: number | null; className?: string }) {
  const percent = usePercent();
  const known = typeof value === "number";
  const width = known ? `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` : "0%";
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={known ? Math.round(value * 100) : undefined}
      className={cn("relative flex h-10 items-center gap-2.5 overflow-hidden rounded-md bg-primary/12 px-4 text-[14px] font-medium", className)}
    >
      <span aria-hidden className="absolute inset-y-0 left-0 bg-primary/22 transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width }} />
      <LoaderCircleIcon className="relative size-4 animate-spin text-primary" />
      <span className="relative min-w-0 flex-1 truncate">{label}</span>
      {known && <span className="relative text-[13px] text-foreground/70 tabular-nums">{percent.format(value)}</span>}
    </div>
  );
}
