import { cn } from "cn";
import { useState } from "react";
import { AlertTriangleIcon, XIcon } from "~/components/icons";
import { useMessages } from "~/i18n/context";
import { useMemoryCheck } from "~/lib/memory";

export function MemoryWarning({ neededMb, className }: { neededMb: number; className?: string }) {
  const t = useMessages().components.memoryWarning;
  const check = useMemoryCheck(neededMb);
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || check.level === "ok") return null;

  const title =
    check.reason === "highHeap"
      ? t.highHeap(check.heapPercent ?? 0)
      : check.reason === "mobileHeavy"
        ? t.mobileHeavy
        : t.lowRam(check.deviceMemoryGb);

  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13.5px] leading-snug",
        check.level === "critical"
          ? "border-destructive/30 bg-destructive/8 text-foreground"
          : "border-brand/30 bg-brand/8 text-foreground",
        className,
      )}
    >
      <AlertTriangleIcon
        aria-hidden
        className={cn("mt-0.5 size-4 shrink-0", check.level === "critical" ? "text-destructive" : "text-brand")}
      />
      <p className="min-w-0 flex-1 text-pretty">
        <span className="font-medium">{title}. </span>
        <span className="text-muted-foreground">{t.advice(check.neededMb)}</span>
      </p>
      <button
        type="button"
        aria-label={t.dismiss}
        onClick={() => setDismissed(true)}
        className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
      >
        <XIcon className="size-3.5" />
      </button>
    </div>
  );
}
