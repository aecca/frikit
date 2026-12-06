import { Link } from "react-router";
import { Art, type ArtId } from "~/components/art";
import { ToolIcon } from "~/components/tool-icon";
import { ToolTiles } from "~/components/tool-tiles";
import { useLang, useMessages } from "~/i18n/context";
import { useHubLabels } from "~/i18n/hub";
import { formatNames, formatPath, formats, formatTools, popularTools } from "~/lib/formats";
import { categoryPath } from "~/lib/paths";
import { groups, toolById, toolHref, tools } from "~/lib/registry";

const heading = "mb-3.5 flex items-baseline gap-2.5 text-[17px] font-semibold tracking-[-0.01em]";

function FormatTiles() {
  const lang = useLang();
  const labels = useHubLabels();
  const pdfCount = groups.find((group) => group.category === "pdf")?.tools.length ?? 0;
  const tiles: { id: ArtId; name: string; to: string; count: number }[] = [
    { id: "pdf", name: "PDF", to: categoryPath(lang, "pdf"), count: pdfCount },
    ...formats.map((format) => ({
      id: format,
      name: formatNames[format],
      to: formatPath(lang, format),
      count: formatTools[format].length,
    })),
  ];
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-4 @lg/main:grid-cols-3 @3xl/main:grid-cols-4 @5xl/main:grid-cols-6">
      {tiles.map((tile) => (
        <li key={tile.id}>
          <Link to={tile.to} prefetch="intent" className="group block rounded-2xl">
            <Art id={tile.id} className="w-full" />
            <span className="mt-0.5 flex items-baseline justify-between gap-2 px-2">
              <span className="font-semibold">{tile.name}</span>
              <span className="text-[12.5px] text-muted-foreground tabular-nums">{labels.tools(tile.count)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ToolDirectory() {
  const lang = useLang();
  const messages = useMessages();
  return (
    <div className="gap-10 @xl/main:columns-2 @4xl/main:columns-3">
      {groups.map((group) => (
        <section key={group.category} className="mb-8 break-inside-avoid">
          <h3 className="mb-1.5 flex items-baseline gap-2 border-b pb-2">
            <Link
              to={categoryPath(lang, group.category)}
              prefetch="intent"
              className="font-semibold transition-colors hover:text-brand"
            >
              {messages.app.categories[group.category]}
            </Link>
            <span className="text-[12.5px] text-muted-foreground tabular-nums">{group.tools.length}</span>
          </h3>
          <ul>
            {group.tools.map((tool) => (
              <li key={tool.id}>
                <Link
                  to={toolHref(tool, lang)}
                  prefetch="intent"
                  className="-mx-1.5 flex h-8 items-center gap-2.5 rounded-md px-1.5 text-[14px] text-foreground/80 transition-colors hover:bg-accent hover:text-foreground"
                >
                  <ToolIcon node={tool.icon} className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{messages.tools[tool.id].name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function HomeHubs() {
  const messages = useMessages();
  const labels = useHubLabels();
  return (
    <>
      <section aria-labelledby="popular-heading" className="px-2 pt-8 sm:px-4">
        <h2 id="popular-heading" className={heading}>
          {labels.popular}
        </h2>
        <ToolTiles tools={popularTools.map(toolById)} />
      </section>
      <section aria-labelledby="formats-heading" className="px-2 pt-10 sm:px-4">
        <h2 id="formats-heading" className={heading}>
          {labels.byFormat}
        </h2>
        <FormatTiles />
      </section>
      <section aria-labelledby="all-heading" className="px-2 pt-10 sm:px-4">
        <h2 id="all-heading" className={heading}>
          {messages.home.allTools}
          <span className="text-sm font-normal text-muted-foreground tabular-nums">{tools.length}</span>
        </h2>
        <ToolDirectory />
      </section>
    </>
  );
}
