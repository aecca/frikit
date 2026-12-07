import { useRef, useState } from "react";
import { CheckIcon, CopyIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";

export function CopyButton({
  value,
  label,
  size = "default",
}: {
  value: string;
  label?: string;
  size?: "default" | "sm";
}) {
  const t = useMessages().app;
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const copied = copiedValue !== null && copiedValue === value;

  return (
    <Button
      variant="outline"
      size={size}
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
      <span key={copied ? "label-done" : "label-copy"} className="animate-in duration-200 fade-in-0 motion-reduce:animate-none">
        {copied ? t.copied : (label ?? t.copy)}
      </span>
    </Button>
  );
}
