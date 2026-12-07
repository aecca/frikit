import { Link } from "react-router";
import { ArrowRightIcon, BotIcon } from "~/components/icons";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { useHubLabels } from "~/i18n/hub";
import { categoryPath } from "~/lib/paths";
import { groups, toolHref, tools } from "~/lib/registry";
import { growIntoTool } from "~/lib/grow";
import { preloadToolUi } from "~/lib/tool-ui";

const shown = 5;

export function TopTools() {
  const lang = useLang();
  const messages = useMessages();
  const labels = useHubLabels();
  return (
    <section aria-labelledby="top-heading" className="mx-auto mt-[clamp(5.5rem,14vh,8.5rem)] w-full max-w-[64rem] px-5 @3xl/main:px-8">
      <h2 id="top-heading" className="reveal text-[1.625rem] leading-[1.2] font-normal tracking-[-0.025em] text-balance @xl/main:text-[2rem]">
        <span className="block">{labels.tools(tools.length)}</span>
        <span className="block text-muted-foreground">{messages.home.free}</span>
      </h2>
      <div className="mt-10 grid gap-x-10 gap-y-11 @2xl/main:grid-cols-2 @4xl/main:grid-cols-3">
        {groups.map((group) => {
          const name = messages.app.categories[group.category];
          return (
            <section key={group.category} aria-labelledby={`top-${group.category}`} className="reveal">
              <h3 id={`top-${group.category}`} className="flex items-center gap-2.5 pb-2">
                <ToolIcon category={group.category} className="size-[18px] shrink-0 text-(--tone)" />
                <Link
                  viewTransition
                  to={categoryPath(lang, group.category)}
                  prefetch="intent"
                  className="text-[16.5px] tracking-[-0.01em] transition-colors duration-150 hover:text-muted-foreground"
                >
                  {name}
                </Link>
                <span className="ml-auto text-[13px] text-muted-foreground tabular-nums">{group.tools.length}</span>
              </h3>
              <ul className="-mx-2.5">
                {group.tools.slice(0, shown).map((tool) => (
                  <li key={tool.id}>
                    <Link
                      viewTransition
                      to={toolHref(tool, lang)}
                      prefetch="intent"
                      onClick={growIntoTool}
                      onPointerEnter={() => preloadToolUi(tool.id)}
                      onFocus={() => preloadToolUi(tool.id)}
                      className="group flex h-9 items-center gap-3 rounded-lg px-2.5 text-[14.5px] text-foreground/85 outline-none transition-colors duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:bg-foreground/[0.04] focus-visible:ring-3 focus-visible:ring-ring/20"
                    >
                      <ToolIcon tool={tool} className="size-4 shrink-0 text-foreground/45 transition-colors duration-150 group-hover:text-(--tone) group-focus-visible:text-(--tone)" />
                      <span className="min-w-0 truncate">{messages.tools[tool.id].name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              {group.tools.length > shown && (
                <Link
                  viewTransition
                  to={categoryPath(lang, group.category)}
                  prefetch="intent"
                  className="group mt-1.5 inline-flex items-center gap-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
                >
                  {messages.home.showAll(group.tools.length)}
                  <ArrowRightIcon className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
                </Link>
              )}
            </section>
          );
        })}
      </div>
      <p className="mt-20 flex items-center justify-center gap-2 pb-24 text-center text-[13px] text-pretty text-muted-foreground">
        <BotIcon className="size-4 shrink-0" />
        {messages.home.ask.agents}
      </p>
    </section>
  );
}
