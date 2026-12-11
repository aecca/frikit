import { cn } from "cn";
import { type FormEvent, Fragment, type MouseEvent, useEffect, useMemo, useRef, useState } from "react";
import { data, Link, useLocation } from "react-router";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { CountryCount } from "~/components/country-count";
import { FaqSection } from "~/components/faq-section";
import { CountryFlag } from "~/components/flag";
import { HubChips } from "~/components/hub-chips";
import { ArrowRightIcon, CheckIcon, CodeIcon, StarFillIcon, StarIcon, XIcon } from "~/components/icons";
import { PageBar } from "~/components/page-bar";
import { PlanLink } from "~/components/plan-link";
import { ToolFeedback } from "~/components/tool-feedback";
import { ToolHost } from "~/components/tool-host";
import { ToolIcon } from "~/components/tool-icon";
import { ToolList } from "~/components/tool-list";
import { Button } from "~/components/ui/button";
import { Tip } from "~/components/ui/tooltip";
import { CanvasBarSlot } from "~/components/workspace";
import { allMessages } from "~/i18n/all.server";
import { useLang, useMessages } from "~/i18n/context";
import { useHubLabels } from "~/i18n/hub";
import { recordToolUse, recordToolView } from "~/lib/analytics";
import { type Country, countries } from "~/lib/country";
import { countryHeadings, countryPath } from "~/lib/country-pages";
import { countryTools } from "~/lib/country-pages.server";
import { useEmbedMode } from "~/lib/embed";
import { faqsForTool } from "~/lib/faq.server";
import { settleGrow } from "~/lib/grow";
import { keyed } from "~/lib/keys";
import { findLanding, landingAlternates, landingHref } from "~/lib/landings";
import { categoryPath, homePath, langFromRequest } from "~/lib/paths";
import { adoptPlan, clearPlan, useActivePlan } from "~/lib/plan";
import { findTool, groups, nextTools, relatedTools, toolAlternates, toolById, toolHref } from "~/lib/registry";
import { metaDescription, pageMeta, toolJsonLd, toolTitle } from "~/lib/seo.server";
import { rememberVisit, toggleStar, useShelf } from "~/lib/shelf";
import { tagKeywords, toolTags, type ToolTag } from "~/lib/tool-tags";
import type { ToolId, ToolInfo } from "~/lib/types";
import type { Route } from "./+types/tool";

export function loader({ request, params }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const landing = findLanding(lang, params.slug);
  const tool = landing ? toolById(landing.tool) : findTool(lang, params.slug);
  if (!tool) throw data(null, { status: 404 });
  const messages = allMessages[lang];
  const texts = landing ? messages.landings[landing.id] : messages.tools[tool.id];
  const t = messages.app;
  const description = metaDescription(lang, texts.description);
  const faqs = landing ? messages.landings[landing.id].faqs : faqsForTool(lang, tool, texts.name, texts.description);
  const shown = countries.filter((country) => countryTools(country).includes(tool.id));
  const tags = toolTags({ tool, lang, messages, countries: shown, landing: landing?.id });
  return {
    id: tool.id,
    landing: landing?.id,
    faqs,
    countries: shown,
    meta: pageMeta({
      lang,
      title: toolTitle(lang, texts.name),
      description,
      alternates: landing ? landingAlternates(landing) : toolAlternates(tool),
      imagePath: `/og/${lang}-${tool.category}.png`,
      imageAlt: `${texts.name} · frikit`,
      jsonLd: toolJsonLd({
        lang,
        name: texts.name,
        description,
        path: landing ? landingHref(landing, lang) : toolHref(tool, lang),
        category: tool.category,
        categoryName: t.categories[tool.category],
        categoryUrlPath: categoryPath(lang, tool.category),
        homeName: t.nav.home,
        homeUrlPath: homePath(lang),
        keywords: tagKeywords(texts.keywords, tags),
        faqs,
      }),
    }),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return loaderData.meta;
}

export default function ToolPage({ loaderData }: Route.ComponentProps) {
  const lang = useLang();
  const messages = useMessages();
  const embedded = useEmbedMode();
  const [showEmbed, setShowEmbed] = useState(false);
  const [barSlot, setBarSlot] = useState<HTMLDivElement | null>(null);
  const tool = toolById(loaderData.id);
  const texts = messages.tools[tool.id];
  const landing = loaderData.landing ? messages.landings[loaderData.landing] : undefined;
  const heading = landing ?? texts;
  const home = tool.countries?.length === 1 && tool.countries[0] !== "other" ? tool.countries[0] : undefined;
  const group = groups.find((item) => item.category === tool.category);
  const related = relatedTools(tool);
  const next = useMemo(() => nextTools(tool), [tool]);
  const faqs = loaderData.faqs;
  const embedSnippet = `<iframe src="https://frikit.app${toolHref(tool, lang)}?embed=1" title="${texts.name.replace(/"/g, "&quot;")} · frikit" width="100%" height="640" style="border:1px solid #e5e5e5;border-radius:12px" loading="lazy"></iframe>`;

  const usedTool = useRef<ToolId | null>(null);
  const sampledTool = useRef<ToolId | null>(null);

  useEffect(() => {
    rememberVisit(tool.id);
    recordToolView(tool.id, lang);
  }, [tool.id, lang]);

  function noteUse() {
    if (usedTool.current === tool.id || sampledTool.current === tool.id) return;
    usedTool.current = tool.id;
    recordToolUse(tool.id, lang);
  }

  function noteInput(event: FormEvent) {
    if (event.target instanceof HTMLInputElement && event.target.files?.length) sampledTool.current = null;
    noteUse();
  }

  useEffect(() => {
    function bring(event: DragEvent | ClipboardEvent) {
      const files = "dataTransfer" in event ? event.dataTransfer?.files : event.clipboardData?.files;
      if (files?.length) sampledTool.current = null;
    }
    window.addEventListener("drop", bring, true);
    window.addEventListener("paste", bring, true);
    return () => {
      window.removeEventListener("drop", bring, true);
      window.removeEventListener("paste", bring, true);
    };
  }, []);

  function noteClick(event: MouseEvent) {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest("[data-sample]")) sampledTool.current = tool.id;
    else if (event.target.closest("button, a[href], label, [role='button'], [role='tab'], [role='option']")) noteUse();
  }

  useEffect(() => {
    const settle = setTimeout(settleGrow, 700);
    return () => clearTimeout(settle);
  }, [tool.id]);

  return (
    <div data-tool-page="" className="flex flex-1 flex-col @4xl/main:has-[[data-canvas-bar]]:[--bar-room:3.25rem]">
      <PageBar
        back={embedded ? undefined : categoryPath(lang, tool.category)}
        backLabel={messages.app.categories[tool.category]}
        backIcon={(className) => <ToolIcon category={tool.category} className={`${className} text-(--tone)`} />}
        onDevice={tool.internet !== "always"}
        offline={tool.internet === "first-use" ? "first-use" : tool.internet ? undefined : "now"}
        slot={setBarSlot}
        actions={
          !embedded && (
            <>
              <Star id={tool.id} />
              <button
                type="button"
                aria-expanded={showEmbed}
                title={messages.app.frame.embed}
                onClick={() => setShowEmbed((open) => !open)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[12.5px] text-muted-foreground transition-colors outline-none hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20 max-sm:offline:hidden",
                  showEmbed && "bg-foreground/[0.05] text-foreground",
                )}
              >
                <CodeIcon aria-hidden className="size-3.5" />
                <span className="max-md:sr-only group-has-[[data-canvas-bar]]/page-bar:sr-only">{messages.app.frame.embed}</span>
              </button>
            </>
          )
        }
      >
        {!embedded && home && <CountryLink country={home} />}
        <h1 className="min-w-0 truncate text-[15px] font-medium">{heading.name}</h1>
        <p className="min-w-0 flex-1 truncate text-[13.5px] text-muted-foreground max-lg:hidden group-has-[[data-canvas-bar]]/page-bar:hidden">{heading.description}</p>
      </PageBar>
      {!embedded && showEmbed && (
        <div className="grid animate-in gap-2 border-b bg-muted/35 px-(--gutter) py-3 duration-200 fade-in slide-in-from-top-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{messages.app.frame.embedHint}</p>
            <div className="flex items-center gap-1.5">
              <CopyButton value={embedSnippet} size="sm" />
              <Button variant="ghost" size="icon-sm" aria-label={messages.app.frame.closeEmbed} onClick={() => setShowEmbed(false)}>
                <XIcon />
              </Button>
            </div>
          </div>
          <CodeView code={embedSnippet} language="html" wrap className="max-h-24 p-2.5 text-xs" />
        </div>
      )}
      {!embedded && <PlanBar id={tool.id} />}
      <div
        className="flex flex-col [view-transition-name:tool]"
        onInputCapture={noteInput}
        onChangeCapture={noteInput}
        onDropCapture={noteUse}
        onPasteCapture={noteUse}
        onClickCapture={noteClick}
      >
        <CanvasBarSlot value={barSlot}>
          <ToolHost key={tool.id} id={tool.id} next={next} />
        </CanvasBarSlot>
      </div>
      {!embedded && <ToolFeedback tool={tool.id} />}
      {!embedded && related.length > 0 && <RelatedTools tool={tool} related={related} inCategory={group?.tools ?? related} />}
      {!embedded && <FaqSection items={faqs} className="px-(--gutter) pt-6" />}
      {!embedded && <ToolTags tags={toolTags({ tool, lang, messages, countries: loaderData.countries, landing: loaderData.landing })} />}
    </div>
  );
}

function ToolTags({ tags }: { tags: ToolTag[] }) {
  const labels = useHubLabels();
  return (
    <nav aria-label={labels.tags} className="reveal px-(--gutter) pt-12 pb-20">
      <HubChips label={labels.tags} links={tags} />
    </nav>
  );
}

function CountryLink({ country }: { country: Country }) {
  const lang = useLang();
  const label = countryHeadings[country][lang];
  return (
    <Tip label={label}>
      <Link
        viewTransition
        to={countryPath(lang, country)}
        prefetch="intent"
        aria-label={label}
        className="-mx-1 grid size-7 shrink-0 place-items-center rounded-md outline-none transition-colors hover:bg-foreground/[0.05] focus-visible:ring-3 focus-visible:ring-ring/20"
      >
        <CountryFlag country={country} />
      </Link>
    </Tip>
  );
}

function PlanBar({ id }: { id: ToolId }) {
  const plan = useActivePlan(id);
  const messages = useMessages();
  const { hash } = useLocation();
  useEffect(() => adoptPlan(id, hash), [id, hash]);
  if (!plan) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b bg-muted/45 px-(--gutter) py-2 text-xs">
      <span className="font-semibold text-muted-foreground tabular-nums">
        {messages.app.planStep(plan.current + 1, plan.steps.length)}
      </span>
      <ol className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        {keyed(plan.steps, (step) => step).map(({ key, item: stepId }, index) => {
          const done = index < plan.current;
          const active = index === plan.current;
          return (
            <Fragment key={key}>
              {index > 0 && <ArrowRightIcon aria-hidden className="size-3 text-muted-foreground" />}
              <li
                aria-current={active ? "step" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5",
                  active && "bg-foreground font-medium text-background",
                  done && "text-success",
                  !active && !done && "text-muted-foreground",
                )}
              >
                {done ? (
                  <CheckIcon aria-hidden className="size-3" />
                ) : (
                  <span className="tabular-nums opacity-75">{index + 1}.</span>
                )}
                <span>{messages.tools[stepId].name}</span>
              </li>
            </Fragment>
          );
        })}
      </ol>
      <PlanLink plan={plan} />
      <button
        type="button"
        aria-label={messages.app.dismissPlan}
        onClick={clearPlan}
        className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
      >
        <XIcon className="size-3.5" />
      </button>
    </div>
  );
}

function RelatedTools({ tool, related, inCategory }: { tool: ToolInfo; related: ToolInfo[]; inCategory: ToolInfo[] }) {
  const lang = useLang();
  const messages = useMessages();
  const categoryName = messages.app.categories[tool.category];
  return (
    <section aria-labelledby="related-tools-heading" className="border-t px-(--gutter) pt-12 pb-10">
      <div>
        <div className="reveal flex items-baseline justify-between gap-4">
          <h2 id="related-tools-heading" className="text-[1.375rem] leading-tight font-normal tracking-[-0.02em] text-balance">
            {messages.app.nav.moreIn(categoryName)}
          </h2>
          <Link viewTransition
            to={categoryPath(lang, tool.category)}
            prefetch="intent"
            className="group inline-flex shrink-0 items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <CountryCount tools={inCategory}>{messages.home.showAll}</CountryCount>
            <ArrowRightIcon aria-hidden className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
          </Link>
        </div>
        <ToolList tools={related} limit={6} className="reveal mt-5 @6xl/main:grid-cols-3" />
      </div>
    </section>
  );
}

function Star({ id }: { id: ToolId }) {
  const t = useMessages().app.frame;
  const starred = useShelf().starred.includes(id);
  return (
    <button
      type="button"
      aria-pressed={starred}
      aria-label={starred ? t.unstar : t.star}
      title={starred ? t.unstar : t.star}
      onClick={() => toggleStar(id)}
      className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-foreground/[0.04] hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20"
    >
      {starred ? <StarFillIcon className="size-4 text-brand" /> : <StarIcon className="size-4" />}
    </button>
  );
}
