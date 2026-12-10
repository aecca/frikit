import { cn } from "cn";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { growIntoTool } from "~/lib/grow";
import { planHref } from "~/lib/plan";
import { recipePlaces, recipes } from "~/lib/recipes";
import { toolById } from "~/lib/registry";
import { preloadToolUi } from "~/lib/tool-ui";

export function Recipes({ className, style }: { className?: string; style?: CSSProperties }) {
  const lang = useLang();
  const t = useMessages().recipes;
  return (
    <section aria-labelledby="top-recipes" style={style} className={cn("w-full max-w-[42rem] text-left", className)}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pb-2">
        <ToolIcon glyph="flow-arrow" className="size-[18px] shrink-0 text-muted-foreground" />
        <h2 id="top-recipes" className="text-[16.5px] tracking-[-0.01em]">
          {t.title}
        </h2>
        <p className="text-[13px] text-muted-foreground">{t.lead}</p>
      </div>
      <ul className="grid gap-x-6 @xl/main:grid-cols-2">
        {recipes.map((recipe) => {
          const place = recipePlaces(recipe);
          if (!place) return null;
          const first = toolById(recipe.steps[0]);
          return (
            <li key={recipe.id} data-in={place.in} className="-mx-2.5">
              <Link
                viewTransition
                to={planHref(recipe, lang)}
                prefetch="intent"
                onClick={growIntoTool}
                onPointerEnter={() => preloadToolUi(first.id)}
                onFocus={() => preloadToolUi(first.id)}
                className="group flex h-9 items-center gap-3 rounded-lg px-2.5 text-[14.5px] text-foreground/85 outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:bg-foreground/[0.04] focus-visible:ring-3 focus-visible:ring-ring/20"
              >
                <ToolIcon tool={first} className="size-4 shrink-0 text-foreground/55 transition-colors duration-150 group-hover:text-(--tone) group-focus-visible:text-(--tone)" />
                <span className="min-w-0 truncate">{t.names[recipe.id]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
