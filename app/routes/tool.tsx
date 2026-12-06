import { cn } from "cn";
import { ArrowRightIcon, CheckIcon, ChevronRightIcon, Code2Icon, LockKeyholeIcon, StarIcon, XIcon } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import { data, Link } from "react-router";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { FaqSection } from "~/components/faq-section";
import { ToolHost } from "~/components/tool-host";
import { ToolIcon } from "~/components/tool-icon";
import { allMessages } from "~/i18n/all.server";
import { useLang, useMessages } from "~/i18n/context";
import { recordToolView } from "~/lib/analytics";
import { useEmbedMode } from "~/lib/embed";
import { faqsForTool } from "~/lib/faq";
import { keyed } from "~/lib/keys";
import { categoryPath, homePath, langFromRequest } from "~/lib/paths";
import { clearPlan, useActivePlan } from "~/lib/plan";
import { findTool, groups, nextTools, relatedTools, toolAlternates, toolById, toolHref } from "~/lib/registry";
import { pageMeta, toolJsonLd } from "~/lib/seo.server";
import { rememberVisit, toggleStar, useShelf } from "~/lib/shelf";
import type { ToolId, ToolInfo } from "~/lib/types";
import type { Route } from "./+types/tool";

export function loader({ request, params }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const tool = findTool(lang, params.slug);
  if (!tool) throw data(null, { status: 404 });
  const messages = allMessages[lang];
  const texts = messages.tools[tool.id];
  const t = messages.app;
  const metaDescription = `${texts.description} ${t.seoSuffix}`;
  const faqs = faqsForTool(lang, tool.category, texts.name, texts.description);
  return {
    id: tool.id,
    meta: pageMeta({
      lang,
      title: `${texts.name} · frikit`,
      description: metaDescription,
      alternates: toolAlternates(tool),
      imagePath: `/og/${lang}-${tool.category}.png`,
      imageAlt: `${texts.name} · frikit`,
      jsonLd: toolJsonLd({
        lang,
        name: texts.name,
        description: metaDescription,
        path: toolHref(tool, lang),
        category: tool.category,
        categoryName: t.categories[tool.category],
        categoryUrlPath: categoryPath(lang, tool.category),
        homeName: t.nav.home,
        homeUrlPath: homePath(lang),
        keywords: texts.keywords,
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
  const tool = toolById(loaderData.id);
  const texts = messages.tools[tool.id];
  const group = groups.find((item) => item.category === tool.category);
  const related = relatedTools(tool, 6);
  const faqs = faqsForTool(lang, tool.category, texts.name, texts.description);
  const embedSnippet = `<iframe src="https://frikit.app${toolHref(tool, lang)}?embed=1" title="${texts.name.replace(/"/g, "&quot;")} · frikit" width="100%" height="640" style="border:1px solid #e5e5e5;border-radius:12px" loading="lazy"></iframe>`;

  useEffect(() => {
    rememberVisit(tool.id);
    recordToolView(tool.id, lang);
  }, [tool.id, lang]);

  return (
    <div data-tool-page="" className="flex flex-1 flex-col">
      <header className="flex items-start gap-3 border-b px-5 py-3 sm:px-6 working:items-center working:py-1.5">
        <div className="min-w-0 flex-1 working:flex working:items-center working:gap-1">
          {!embedded && (
            <nav
              aria-label={messages.app.nav.breadcrumb}
              className="mb-0.5 flex shrink-0 items-center gap-1 text-xs text-muted-foreground working:mb-0 working:text-[13px] working:max-sm:hidden"
            >
              <Link to={homePath(lang)} className="transition-colors hover:text-foreground">
                {messages.app.nav.home}
              </Link>
              <ChevronRightIcon aria-hidden className="size-3 shrink-0" />
              <Link to={categoryPath(lang, tool.category)} className="transition-colors hover:text-foreground">
                {messages.app.categories[tool.category]}
              </Link>
              <ChevronRightIcon aria-hidden className="hidden size-3 shrink-0 working:block" />
            </nav>
          )}
          <div className="flex min-w-0 items-center gap-0.5">
            <h1 className="truncate text-[17px] leading-7 font-semibold tracking-[-0.01em] working:text-[14px] working:font-medium">{texts.name}</h1>
            {!embedded && <Star id={tool.id} />}
          </div>
          <p className="line-clamp-2 text-[13.5px] text-pretty text-muted-foreground sm:line-clamp-1 working:hidden" title={texts.description}>
            {texts.description}
          </p>
        </div>
        {!embedded && (
          <div className="mt-1 flex shrink-0 items-center gap-1.5 working:mt-0">
            <button
              type="button"
              aria-expanded={showEmbed}
              aria-label={messages.app.frame.embed}
              title={messages.app.frame.embed}
              onClick={() => setShowEmbed((prev) => !prev)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground working:py-0.5",
                showEmbed && "border-foreground/30 bg-accent text-foreground",
              )}
            >
              <Code2Icon aria-hidden className="size-3.5" />
              <span className="max-md:hidden">{messages.app.frame.embed}</span>
            </button>
            <span className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] text-muted-foreground max-sm:hidden working:py-0.5">
              <LockKeyholeIcon aria-hidden className="size-3.5" />
              {messages.app.frame.local}
            </span>
          </div>
        )}
      </header>
      {!embedded && showEmbed && (
        <div className="grid gap-2 border-b bg-muted/35 px-5 py-3 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{messages.app.frame.embedHint}</p>
            <div className="flex items-center gap-1.5">
              <CopyButton value={embedSnippet} size="sm" />
              <button
                type="button"
                aria-label={messages.app.dismissPlan}
                onClick={() => setShowEmbed(false)}
                className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <XIcon className="size-3.5" />
              </button>
            </div>
          </div>
          <CodeView code={embedSnippet} language="html" wrap className="max-h-24 p-2.5 text-xs" />
        </div>
      )}
      {!embedded && <PlanBar id={tool.id} />}
      <div className={cn("flex flex-1 flex-col", tool.layout === "workspace" && !embedded && "min-h-[calc(100dvh-6.25rem)] working:min-h-[calc(100dvh-3.625rem)]")}>
        <ToolHost key={tool.id} id={tool.id} next={nextTools(tool)} />
      </div>
      {!embedded && related.length > 0 && <RelatedTools tool={tool} related={related} totalInCategory={group?.tools.length ?? related.length} />}
      {!embedded && <FaqSection items={faqs} className="border-t px-5 py-8 sm:px-8" />}
    </div>
  );
}

function PlanBar({ id }: { id: ToolId }) {
  const plan = useActivePlan(id);
  const messages = useMessages();
  if (!plan) return null;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b bg-muted/45 px-5 py-2 text-xs sm:px-6">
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

function RelatedTools({ tool, related, totalInCategory }: { tool: ToolInfo; related: ToolInfo[]; totalInCategory: number }) {
  const lang = useLang();
  const messages = useMessages();
  const categoryName = messages.app.categories[tool.category];
  return (
    <section aria-labelledby="related-tools-heading" className="border-t px-5 py-8 sm:px-8">
      <div className="mx-auto grid max-w-5xl gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="related-tools-heading" className="text-sm font-semibold">
            {messages.app.nav.moreIn(categoryName)}
          </h2>
          <Link
            to={categoryPath(lang, tool.category)}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {messages.home.showAll(totalInCategory)}
            <ArrowRightIcon aria-hidden className="size-3.5" />
          </Link>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {related.map((other) => (
            <li key={other.id}>
              <Link
                to={toolHref(other, lang)}
                className="flex items-start gap-2.5 rounded-xl border bg-card p-3 transition-colors hover:border-foreground/20 hover:bg-muted/40"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <ToolIcon node={other.icon} className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{messages.tools[other.id].name}</span>
                  <span className="line-clamp-1 text-xs text-muted-foreground">{messages.tools[other.id].description}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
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
      className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <StarIcon className={cn("size-4", starred && "fill-brand text-brand")} />
    </button>
  );
}
