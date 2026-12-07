import type { ReactNode } from "react";
import { ArrowUpRightIcon } from "~/components/icons";
import { useMessages } from "~/i18n/context";

export function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  const t = useMessages().app;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-0.5 text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
    >
      {children}
      <ArrowUpRightIcon aria-hidden className="size-3.5" />
      <span className="sr-only">{t.newTab}</span>
    </a>
  );
}
