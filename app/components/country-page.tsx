import { cn } from "cn";
import { type CSSProperties, Fragment, type ReactNode } from "react";
import { ExternalLink } from "~/components/external-link";
import { CountryFlag } from "~/components/flag";
import { HubHeader, HubLinks } from "~/components/hub-page";
import { ToolList } from "~/components/tool-list";
import { useMessages } from "~/i18n/context";
import { useHubLabels } from "~/i18n/hub";
import type { Country } from "~/lib/country";
import type { CountrySources, CountryTool, SourceSite } from "~/lib/country-pages";
import { useEntrance } from "~/lib/entrance";
import { groups, toolById } from "~/lib/registry";

function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  const t = useMessages().app;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      title={href}
      className="text-foreground underline decoration-border underline-offset-[3px] transition-colors hover:decoration-foreground"
    >
      {children}
      <span className="sr-only"> {t.newTab}</span>
    </a>
  );
}

function Site({ site }: { site: SourceSite }) {
  if ("url" in site) return <SourceLink href={site.url}>{site.name}</SourceLink>;
  return (
    <span>
      {site.name}:{" "}
      {site.links.map((link, index) => (
        <Fragment key={link.url}>
          {index > 0 && ", "}
          <SourceLink href={link.url}>{link.text}</SourceLink>
        </Fragment>
      ))}
    </span>
  );
}

function Sources({ sources }: { sources: CountrySources }) {
  const labels = useHubLabels();
  return (
    <section aria-labelledby="sources" className="mt-16">
      <div className="reveal">
        <h2 id="sources" className="text-[19px] font-medium tracking-[-0.015em]">
          {labels.sources}
        </h2>
        <p className="mt-1.5 max-w-2xl text-[14px] text-pretty text-muted-foreground">
          {labels.sourcesNote(sources.checked)} <ExternalLink href={sources.data}>{labels.allData}</ExternalLink>
        </p>
      </div>
      <div className="mt-7 gap-x-10 @3xl/main:columns-2">
        {sources.groups.map((group) => (
          <section key={group.key} aria-labelledby={`sources-${group.key}`} className="reveal mb-9 break-inside-avoid">
            <h3 id={`sources-${group.key}`} className="border-b pb-2 text-[13px] font-medium">
              {group.label}
            </h3>
            <dl className="text-[13.5px] leading-snug">
              {group.rows.map((row) => (
                <div key={row.label} className="grid gap-x-6 gap-y-0.5 border-b border-border/60 py-2.5 @md/main:grid-cols-2">
                  <dt className="text-pretty">{row.label}</dt>
                  <dd className="text-pretty text-muted-foreground">
                    {row.sites.map((site, index) => (
                      <Fragment key={site.name}>
                        {index > 0 && (
                          <span aria-hidden className="px-1.5 text-muted-foreground/60">
                            ·
                          </span>
                        )}
                        <Site site={site} />
                      </Fragment>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </section>
  );
}

export function CountryPage({
  country,
  name,
  h1,
  lead,
  tools,
  sources,
}: {
  country: Country;
  name: string;
  h1: string;
  lead: string;
  tools: CountryTool[];
  sources: CountrySources;
}) {
  const t = useMessages().app;
  const enters = useEntrance();
  const listed = tools.map((tool) => toolById(tool.id));
  const fragments = Object.fromEntries(tools.map((tool) => [tool.id, tool.fragment]));
  const sections = groups
    .map((group) => ({ category: group.category, tools: listed.filter((tool) => tool.category === group.category) }))
    .filter((section) => section.tools.length > 0);
  return (
    <>
      <HubHeader
        crumb={
          <span className="flex items-center gap-2">
            <CountryFlag country={country} />
            {name}
          </span>
        }
      />
      <div className="px-(--gutter) pt-8 pb-16 @3xl/main:pt-10">
        <div className="max-w-5xl">
          <div className="flex items-center justify-between gap-8">
            <div className="min-w-0">
              <h1 className={cn(enters && "rise", "max-w-3xl text-[28px] leading-[1.12] font-normal tracking-[-0.03em] text-balance @3xl/main:text-[36px]")}>{h1}</h1>
              <p style={{ "--d": "60ms" } as CSSProperties} className={cn(enters && "rise", "mt-3 max-w-2xl text-[15px] text-pretty text-muted-foreground @3xl/main:text-[16.5px]")}>
                {lead}
              </p>
            </div>
            <span style={{ "--d": "120ms" } as CSSProperties} className={cn(enters && "rise", "shrink-0")}>
              <CountryFlag country={country} className="h-auto w-16 rounded-md @xl/main:w-20 @3xl/main:w-24" />
            </span>
          </div>
          {sections.map((section, index) => (
            <section
              key={section.category}
              aria-labelledby={`tools-${section.category}`}
              className={index === 0 ? "mt-9 @3xl/main:mt-11" : "mt-10"}
            >
              <h2 id={`tools-${section.category}`} className="border-b pb-2.5 text-[13px] text-muted-foreground">
                {t.categories[section.category]}
              </h2>
              <ToolList tools={section.tools} everywhere fragments={fragments} grow className="mt-2" />
            </section>
          ))}
          <Sources sources={sources} />
          <HubLinks current={{ country }} />
        </div>
      </div>
    </>
  );
}
