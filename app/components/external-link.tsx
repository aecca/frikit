import { ArrowUpRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ui } from "~/lib/i18n";
import type { Lang } from "~/lib/paths";

export function ExternalLink({ lang, href, children }: { lang: Lang; href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-0.5 text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
    >
      {children}
      <ArrowUpRightIcon aria-hidden className="size-3.5" />
      <span className="sr-only">{ui[lang].newTab}</span>
    </a>
  );
}
