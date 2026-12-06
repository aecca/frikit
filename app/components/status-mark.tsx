import { CheckIcon, XIcon } from "lucide-react";
import { cn } from "cn";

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
      {ok ? <CheckIcon className="size-3" strokeWidth={3} /> : <XIcon className="size-3" strokeWidth={3} />}
    </span>
  );
}
