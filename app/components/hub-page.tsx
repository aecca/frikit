import { cn } from "cn";
import { ChevronRightIcon, LockKeyholeIcon } from "lucide-react";
import { Link } from "react-router";
import { Art, type ArtId } from "~/components/art";
import { FaqSection } from "~/components/faq-section";
import { ToolRows, ToolTiles } from "~/components/tool-tiles";
import { useLang, useMessages } from "~/i18n/context";
import { useHubLabels } from "~/i18n/hub";
import type { FaqItem } from "~/lib/faq";
import { formatNames, formatPath, formats, popularCount, type Format } from "~/lib/formats";
import { categoryPath, homePath } from "~/lib/paths";
import { groups, toolById } from "~/lib/registry";
import type { Category, ToolId, ToolInfo } from "~/lib/types";

export type HubContent = {
  art: ArtId;
  crumb: string;
  h1: string;
  lead: string;
  tools: ToolInfo[];
  popular: ToolId[];
  faqs: FaqItem[];
  current: { format?: Format; category?: Category };
};

const fewTools = 6;

function HubHeader({ crumb }: { crumb: string }) {
  const lang = useLang();
  const t = useMessages().app;
  return (
    <header className="flex min-h-14 items-center gap-3 border-b px-5 sm:px-6">
      <nav aria-label={t.nav.breadcrumb} className="flex min-w-0 items-center gap-1.5 text-[15px]">
        <Link to={homePath(lang)} className="shrink-0 text-muted-foreground transition-colors hover:text-foreground">
          {t.nav.home}
        </Link>
        <ChevronRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
        <span aria-current="page" className="truncate font-medium">
          {crumb}
        </span>
      </nav>
      <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground max-sm:hidden">
        <LockKeyholeIcon aria-hidden className="size-3.5" />
        {t.frame.local}
      </span>
    </header>
  );
}

function HubLinks({ current }: Pick<HubContent, "current">) {
  const lang = useLang();
  const t = useMessages().app;
  const labels = useHubLabels();
  const chip = "inline-flex h-8 items-center rounded-lg border bg-card px-3 text-sm transition-colors hover:bg-accent";
  const formatLinks = [
    { key: "pdf", name: "PDF", to: categoryPath(lang, "pdf"), active: current.category === "pdf" },
    ...formats.map((format) => ({
      key: format,
      name: formatNames[format],
      to: formatPath(lang, format),
      active: current.format === format,
    })),
  ];
  return (
    <nav aria-label={labels.formats} className="mt-10 grid gap-6 border-t pt-8">
      <div>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">{labels.formats}</h2>
        <ul className="flex flex-wrap gap-2">
          {formatLinks.map((link) => (
            <li key={link.key}>
              <Link
                to={link.to}
                prefetch="intent"
                aria-current={link.active ? "page" : undefined}
                className={cn(chip, "font-medium", link.active && "border-foreground/30 bg-accent")}
              >
                {link.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">{t.nav.otherCategories}</h2>
        <ul className="flex flex-wrap gap-2">
          {groups
            .filter((group) => group.category !== current.category)
            .map((group) => (
              <li key={group.category}>
                <Link to={categoryPath(lang, group.category)} prefetch="intent" className={cn(chip, "gap-1.5")}>
                  {t.categories[group.category]}
                  <span className="text-xs text-muted-foreground tabular-nums">{group.tools.length}</span>
                </Link>
              </li>
            ))}
        </ul>
      </div>
    </nav>
  );
}

function HubTools({ tools, popular }: Pick<HubContent, "tools" | "popular">) {
  const labels = useHubLabels();
  if (tools.length <= fewTools) {
    return (
      <section aria-label={labels.all} className="mt-8">
        <ToolTiles tools={tools} />
      </section>
    );
  }
  const top = popular.slice(0, popularCount).map(toolById);
  return (
    <>
      <section aria-labelledby="popular-heading" className="mt-8">
        <h2 id="popular-heading" className="mb-3 text-[15px] font-semibold">
          {labels.popular}
        </h2>
        <ToolTiles tools={top} />
      </section>
      <section aria-labelledby="all-heading" className="mt-10">
        <h2 id="all-heading" className="mb-1 flex items-baseline gap-2 text-[15px] font-semibold">
          {labels.all}
          <span className="text-sm font-normal text-muted-foreground tabular-nums">{tools.length}</span>
        </h2>
        <ToolRows tools={tools} />
      </section>
    </>
  );
}

export function HubPage({ art, crumb, h1, lead, tools, popular, faqs, current }: HubContent) {
  const labels = useHubLabels();
  const t = useMessages().app;
  return (
    <>
      <HubHeader crumb={crumb} />
      <div className="mx-auto w-full max-w-5xl px-5 pb-16 sm:px-8">
        <section className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 pt-5 @xl/main:gap-x-10 @xl/main:pt-8">
          <h1 className="text-[27px] leading-[1.1] font-semibold tracking-[-0.025em] text-balance @xl/main:self-end @3xl/main:text-[38px]">
            {h1}
          </h1>
          <Art id={art} className="w-28 @xl/main:row-span-2 @xl/main:w-[220px] @4xl/main:w-[300px]" />
          <div className="col-span-2 @xl/main:col-span-1 @xl/main:self-start">
            <p className="mt-3 max-w-xl text-[15px] text-pretty text-muted-foreground @3xl/main:text-[17px]">{lead}</p>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
              <span>{labels.tools(tools.length)}</span>
              <span className="flex items-center gap-1.5">
                <LockKeyholeIcon aria-hidden className="size-3.5" />
                {t.frame.local}
              </span>
            </p>
          </div>
        </section>
        <HubTools tools={tools} popular={popular} />
        <FaqSection items={faqs} className="mt-12 border-t pt-8" />
        <HubLinks current={current} />
      </div>
    </>
  );
}
