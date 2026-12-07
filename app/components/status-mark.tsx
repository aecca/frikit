import { cn } from "cn";
import { CheckBoldIcon, XBoldIcon } from "~/components/icons";

export function StatusMark({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-full text-white",
        ok ? "bg-success" : "bg-destructive",
      )}
    >
      {ok ? <CheckBoldIcon className="size-3" /> : <XBoldIcon className="size-3" />}
    </span>
  );
}
