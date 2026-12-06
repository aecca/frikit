import { Link } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { htmlLang, type Lang } from "~/lib/paths";
import { toolById, toolHref } from "~/lib/registry";
import { useShelf } from "~/lib/shelf";

const formats = new Map<Lang, Intl.RelativeTimeFormat>();

function ago(at: number, lang: Lang) {
  let format = formats.get(lang);
  if (!format) {
    format = new Intl.RelativeTimeFormat(htmlLang[lang], { numeric: "auto" });
    formats.set(lang, format);
  }
  const minutes = Math.round((at - Date.now()) / 60_000);
  if (minutes > -60) return format.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (hours > -24) return format.format(hours, "hour");
  return format.format(Math.round(hours / 24), "day");
}

export function RecentTools() {
  const lang = useLang();
  const messages = useMessages();
  const { recent } = useShelf();
  if (recent.length === 0) return null;
  return (
    <section className="px-2 pt-8 sm:px-4">
      <h2 className="mb-3.5 text-[17px] font-semibold tracking-[-0.01em]">{messages.home.recent}</h2>
      <ul className="flex snap-x snap-mandatory gap-2.5 overflow-x-auto [scrollbar-width:none] max-sm:-mx-4 max-sm:px-4 @xl/main:grid @xl/main:grid-cols-2 @4xl/main:grid-cols-3">
        {recent.slice(0, 3).map((visit) => {
          const tool = toolById(visit.id);
          return (
            <li key={visit.id} className="shrink-0 snap-start max-sm:basis-[82%]">
              <Link
                to={toolHref(tool, lang)}
                prefetch="intent"
                className="flex items-center gap-3 rounded-[14px] border bg-card p-2.5 transition-[border-color,box-shadow] hover:border-input hover:shadow-[0_6px_18px_-10px_oklch(0_0_0/25%)]"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-[9px] border bg-background">
                  <ToolIcon node={tool.icon} className="size-5 text-muted-foreground" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{messages.tools[visit.id].name}</span>
                  <span className="text-[12.5px] text-muted-foreground">{ago(visit.at, lang)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
