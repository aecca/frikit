import { cn } from "cn";
import { useRef, useState } from "react";
import { CheckIcon, CopyIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";

export function CopyButton({
  value,
  label,
  size = "default",
  variant = "outline",
  compact = false,
}: {
  value: string;
  label?: string;
  size?: "default" | "sm";
  variant?: "outline" | "ghost";
  compact?: boolean;
}) {
  const t = useMessages().app;
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const copied = copiedValue !== null && copiedValue === value;

  return (
    <Button
      variant={variant}
      size={size}
      className={compact ? "size-10 px-0" : undefined}
      disabled={!value}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopiedValue(value);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopiedValue(null), 1500);
      }}
    >
      {copied ? (
        <CheckIcon key="icon-done" className="animate-in duration-200 fade-in-0 zoom-in-75 motion-reduce:animate-none" />
      ) : (
        <CopyIcon key="icon-copy" className="animate-in duration-200 fade-in-0 motion-reduce:animate-none" />
      )}
      <span key={copied ? "label-done" : "label-copy"} className={cn("animate-in duration-200 fade-in-0 motion-reduce:animate-none", compact && "sr-only")}>
        {copied ? t.copied : (label ?? t.copy)}
      </span>
    </Button>
  );
}
