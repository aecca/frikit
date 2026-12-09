import { useEffect, useRef, useState } from "react";
import { CheckIcon } from "~/components/icons";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { type Plan, planHref } from "~/lib/plan";

export function PlanLink({ plan }: { plan: Plan }) {
  const lang = useLang();
  const t = useMessages().app;
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    await navigator.clipboard.writeText(new URL(planHref(plan, lang), window.location.href).href);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
    >
      {copied ? <CheckIcon aria-hidden className="size-3.5 text-success" /> : <ToolIcon glyph="link-simple" className="size-3.5" />}
      <span aria-live="polite" className="max-sm:sr-only">
        {copied ? t.copied : t.copyLink}
      </span>
    </button>
  );
}
