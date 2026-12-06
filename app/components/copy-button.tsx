import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "~/components/ui/button";
import { ui } from "~/lib/i18n";
import type { Lang } from "~/lib/paths";

export function CopyButton({
  lang,
  value,
  label,
  size = "default",
}: {
  lang: Lang;
  value: string;
  label?: string;
  size?: "default" | "sm";
}) {
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const copied = copiedValue !== null && copiedValue === value;
  const t = ui[lang];

  useEffect(() => {
    if (copiedValue === null) return;
    const timer = setTimeout(() => setCopiedValue(null), 1500);
    return () => clearTimeout(timer);
  }, [copiedValue]);

  return (
    <Button
      variant="outline"
      size={size}
      disabled={!value}
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopiedValue(value);
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
      {copied ? t.copied : (label ?? t.copy)}
    </Button>
  );
}
