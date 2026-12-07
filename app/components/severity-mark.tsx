import { cn } from "cn";
import { StatusMark } from "~/components/status-mark";

export type Severity = "error" | "warning" | "ok" | "info";

export function SeverityMark({ severity, label }: { severity: Severity; label: string }) {
  if (severity === "ok" || severity === "error") return <StatusMark ok={severity === "ok"} label={label} />;
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-full text-xs leading-none font-bold text-white",
        severity === "warning" ? "bg-brand" : "bg-muted-foreground/70",
      )}
    >
      {severity === "warning" ? "!" : "i"}
    </span>
  );
}
