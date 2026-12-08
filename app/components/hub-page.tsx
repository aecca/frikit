import { cn } from "cn";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { Art, type ArtId } from "~/components/art";
import { CountryCount } from "~/components/country-count";
import { FaqSection } from "~/components/faq-section";
import { PageBar } from "~/components/page-bar";
import { ToolIcon } from "~/components/tool-icon";
import { ToolList } from "~/components/tool-list";
import { useLang, useMessages } from "~/i18n/context";
import { useHubLabels } from "~/i18n/hub";
import { useEntrance } from "~/lib/entrance";
import type { FaqItem } from "~/lib/faq";
import { formatNames, formatPath, formats, isFormat, popularCount } from "~/lib/formats";
import { keywordName, keywordPages, type Keyword } from "~/lib/keywords";
import { categoryPath, homePath } from "~/lib/paths";
import { groups, toolById } from "~/lib/registry";
import type { Category, ToolId, ToolInfo } from "~/lib/types";

export type HubContent = {
  art: ArtId;
  crumb: string;
  h1: string;
  lead: string;
  tools: ToolInfo[];
  popular: readonly ToolId[];
  faqs: FaqItem[];
  current: { keyword?: Keyword; category?: Category };
};

type Chip = { key: string; name: string; to: string; active: boolean };

const chip = "inline-flex h-8 items-center rounded-full border bg-background px-3 text-sm transition-colors hover:border-input hover:bg-foreground/[0.03]";

function HubChips({ label, links }: { label: string; links: Chip[] }) {
  return (
    <div>
      <h2 className="mb-3 text-sm font-medium text-muted-foreground">{label}</h2>
      <ul className="flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.key}>
            <Link
              viewTransition
              to={link.to}
              prefetch="intent"
              aria-current={link.active ? "page" : undefined}
              className={cn(chip, "font-medium", link.active && "border-foreground/30 bg-foreground/[0.05]")}
            >
              {link.name}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HubHeader({ crumb }: { crumb: string }) {
  const lang = useLang();
  const t = useMessages().app;
  return (
    <PageBar back={homePath(lang)} backLabel={t.nav.home} backIcon={(className) => <ToolIcon glyph="house" className={className} />}>
      <span aria-current="page" className="min-w-0 truncate text-[15px] font-medium">
        {crumb}
      </span>
    </PageBar>
  );
}

function HubLinks({ current }: Pick<HubContent, "current">) {
  const lang = useLang();
  const t = useMessages().app;
  const labels = useHubLabels();
  const formatLinks = [
    { key: "pdf", name: "PDF", to: categoryPath(lang, "pdf"), active: current.category === "pdf" },
    ...formats.map((format) => ({
      key: format,
      name: formatNames[format],
      to: formatPath(lang, format),
      active: current.keyword === format,
    })),
  ];
  const topicLinks = keywordPages(lang)
    .filter((page) => !isFormat(page.keyword))
    .map((page) => ({
      key: page.keyword,
      name: keywordName(page.keyword, lang),
      to: page.path,
      active: current.keyword === page.keyword,
    }));
  return (
    <nav aria-label={labels.formats} className="reveal mt-14 grid gap-6">
      <HubChips label={labels.formats} links={formatLinks} />
      <HubChips label={labels.topics} links={topicLinks} />
      <div>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground">{t.nav.otherCategories}</h2>
        <ul className="flex flex-wrap gap-2">
          {groups
            .filter((group) => group.category !== current.category)
            .map((group) => (
              <li key={group.category}>
                <Link viewTransition to={categoryPath(lang, group.category)} prefetch="intent" className={chip}>
                  {t.categories[group.category]}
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
  const listed = new Set(tools.map((tool) => tool.id));
  const ordered = [...new Set([...popular.slice(0, popularCount).filter((id) => listed.has(id)), ...listed])].map(toolById);
  return (
    <section aria-label={labels.all} className="mt-9 @3xl/main:mt-11" style={{ "--from": "120ms" } as CSSProperties}>
      <p className="border-b pb-2.5 text-[13px] text-muted-foreground tabular-nums">
        <CountryCount tools={tools}>{labels.tools}</CountryCount>
      </p>
      <ToolList tools={ordered} grow className="mt-2" />
    </section>
  );
}

export function HubPage({ art, crumb, h1, lead, tools, popular, faqs, current }: HubContent) {
  const enters = useEntrance();
  return (
    <>
      <HubHeader crumb={crumb} />
      <div className="px-(--gutter) pt-8 pb-16 @3xl/main:pt-10">
        <div className="max-w-5xl">
          <div className="flex items-center justify-between gap-8">
            <div className="min-w-0">
              <h1 className={cn(enters && "rise", "max-w-3xl text-[28px] leading-[1.12] font-normal tracking-[-0.03em] text-balance @3xl/main:text-[36px]")}>{h1}</h1>
              <p style={{ "--d": "60ms" } as CSSProperties} className={cn(enters && "rise", "mt-3 max-w-2xl text-[15px] text-pretty text-muted-foreground @3xl/main:text-[16.5px]")}>
                {lead}
              </p>
            </div>
            <Art id={art} style={{ "--d": "120ms", "--peek": "320ms" } as CSSProperties} className="rise w-20 shrink-0 @xl/main:w-24 @3xl/main:w-28" />
          </div>
          <HubTools tools={tools} popular={popular} />
          <FaqSection items={faqs} className="mt-16" />
          <HubLinks current={current} />
        </div>
      </div>
    </>
  );
}
