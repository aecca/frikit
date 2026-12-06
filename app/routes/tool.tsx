import { cn } from "cn";
import { ChevronRightIcon, LockKeyholeIcon, StarIcon } from "lucide-react";
import { useEffect } from "react";
import { data, Link } from "react-router";
import { ToolHost } from "~/components/tool-host";
import { useLang, useMessages } from "~/i18n/context";
import { allMessages } from "~/i18n/all.server";
import { homePath, langFromRequest } from "~/lib/paths";
import { findTool, nextTools, toolAlternates, toolById } from "~/lib/registry";
import { pageMeta } from "~/lib/seo.server";
import { rememberVisit, toggleStar, useShelf } from "~/lib/shelf";
import type { ToolId } from "~/lib/types";
import type { Route } from "./+types/tool";

export function loader({ request, params }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  const tool = findTool(lang, params.slug);
  if (!tool) throw data(null, { status: 404 });
  const texts = allMessages[lang].tools[tool.id];
  return {
    id: tool.id,
    meta: pageMeta({ lang, title: `${texts.name} · frikit`, description: texts.description, alternates: toolAlternates(tool) }),
  };
}

export function meta({ loaderData }: Route.MetaArgs) {
  return loaderData.meta;
}

export default function ToolPage({ loaderData }: Route.ComponentProps) {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.app;
  const tool = toolById(loaderData.id);
  const texts = messages.tools[tool.id];

  useEffect(() => rememberVisit(tool.id), [tool.id]);

  return (
    <>
      <header className="flex min-h-14 items-center gap-3 border-b px-5 sm:px-6">
        <nav aria-label={t.nav.tools} className="flex min-w-0 items-center gap-1.5 text-[15px]">
          <Link
            to={`${homePath(lang)}#${tool.category}`}
            className="shrink-0 text-muted-foreground transition-colors hover:text-foreground max-sm:hidden"
          >
            {t.categories[tool.category]}
          </Link>
          <ChevronRightIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground max-sm:hidden" />
          <h1 className="truncate font-semibold">{texts.name}</h1>
        </nav>
        <Star id={tool.id} />
        <span className="ml-auto flex shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground max-sm:hidden">
          <LockKeyholeIcon aria-hidden className="size-3.5" />
          {t.frame.local}
        </span>
      </header>
      <div className="mx-auto w-full max-w-5xl px-5 pt-6 pb-16 sm:px-8 sm:pt-8">
        <p className="mb-8 max-w-2xl text-pretty text-muted-foreground sm:text-[17px]">{texts.description}</p>
        <ToolHost key={tool.id} id={tool.id} next={nextTools(tool)} />
      </div>
    </>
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
      className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      <StarIcon className={cn("size-4", starred && "fill-brand text-brand")} />
    </button>
  );
}
