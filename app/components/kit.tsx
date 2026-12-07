import { cn } from "cn";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { CountryCount } from "~/components/country-count";
import { PetMark } from "~/components/logo";
import { useLang, useMessages } from "~/i18n/context";
import { useHubLabels } from "~/i18n/hub";
import { categoryPath } from "~/lib/paths";
import { tone } from "~/lib/tone";
import { groups } from "~/lib/registry";
import type { Category } from "~/lib/types";

const rows: { depth: string; drawers: [Category, number][] }[] = [
  { depth: "min-h-[4.25rem] @xl/main:min-h-[4.75rem]", drawers: [["pdf", 1.3], ["images", 1], ["media", 1.15]] },
  { depth: "min-h-[4.75rem] @xl/main:min-h-[5.5rem]", drawers: [["text", 0.9], ["data", 1.3], ["calculators", 1.05]] },
  { depth: "min-h-[5.25rem] @xl/main:min-h-[6.25rem]", drawers: [["documents", 1.1], ["generators", 1], ["dev", 1.2]] },
];

const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.25, vectorEffect: "non-scaling-stroke" } as const;

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

function Binders() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 64 64"
      style={delay(700)}
      className="rise absolute bottom-[calc(100%-1.25rem)] left-[9%] w-12 overflow-visible @xl/main:bottom-[calc(100%-1.5rem)] @xl/main:w-14"
    >
      <rect x="2.5" y="16.5" width="14" height="47" className="fill-background" {...line} />
      <rect x="16.5" y="8.5" width="13" height="55" className="fill-background" {...line} />
      <rect x="35" y="14" width="13" height="50" transform="rotate(16 48 64)" className="fill-muted" {...line} />
      <path d="M6 26h7M6 30h7M20 18h6M20 22h6" {...line} />
      <circle cx="9.5" cy="54" r="2" {...line} />
      <circle cx="23" cy="54" r="2" {...line} />
    </svg>
  );
}

export function Kit({ className }: { className?: string }) {
  const lang = useLang();
  const t = useMessages().app;
  const labels = useHubLabels();
  const listed = new Map(groups.map((group) => [group.category, group.tools]));
  return (
    <div style={delay(280)} className={cn("rise relative w-full max-w-[46rem] text-foreground/85", className)}>
      <Binders />
      <span
        data-eyes
        style={{ ...delay(760), "--land": "1.1s" } as CSSProperties}
        className="rise pet-land absolute right-[11%] bottom-[calc(100%-1.5rem)] z-10 block @xl/main:bottom-[calc(100%-1.875rem)]"
      >
        <PetMark watching className="size-14 @xl/main:size-16" />
      </span>
      <div className="-mx-[1.5%]">
        <svg aria-hidden viewBox="0 0 736 40" preserveAspectRatio="none" className="block h-8 w-full overflow-visible @xl/main:h-10">
          <path d="M0.5 39.5L26 0.5H710L735.5 39.5Z" className="fill-muted" {...line} />
        </svg>
        <div aria-hidden className="h-2 border-x border-b border-current bg-background" />
      </div>
      <div className="border-x border-b border-current">
        {rows.map((row, rowIndex) => (
          <div
            key={row.drawers[0][0]}
            className={cn("grid border-current not-last:border-b", row.depth)}
            style={{ gridTemplateColumns: row.drawers.map(([, width]) => `minmax(0,${width}fr)`).join(" ") }}
          >
            {row.drawers.map(([category], column) => {
              const tools = listed.get(category) ?? [];
              const order = delay(380 + (rowIndex * 3 + column) * 40);
              return (
                <Link viewTransition
                  key={category}
                  to={categoryPath(lang, category)}
                  prefetch="intent"
                  style={tone(category)}
                  className="group relative grid min-w-0 place-content-center justify-items-center gap-2.5 border-current px-1.5 py-3 outline-none transition-colors duration-200 not-last:border-r hover:bg-muted focus-visible:bg-muted @lg/main:px-2"
                >
                  <span style={order} className="rise grid min-w-0 justify-items-center gap-2.5">
                    <span className="max-w-full truncate rounded-[3px] border border-current bg-background px-1.5 py-1 text-[11.5px] leading-none font-medium text-foreground transition duration-200 ease-out group-hover:-translate-y-px group-hover:bg-foreground group-hover:text-background group-focus-visible:bg-foreground group-focus-visible:text-background @lg/main:px-2 @lg/main:text-[12px] motion-reduce:transition-none">
                      {t.categories[category]}
                    </span>
                    <span
                      aria-hidden
                      className="h-1.5 w-10 rounded-full border border-(--tone) bg-(--tone)/20 transition-[width,background-color] duration-200 ease-out group-hover:w-12 group-hover:bg-(--tone) group-focus-visible:bg-(--tone) @xl/main:w-12 @xl/main:group-hover:w-14 motion-reduce:transition-none"
                    />
                  </span>
                  <span
                    aria-hidden
                    style={order}
                    className="rise absolute top-1.5 right-2 hidden text-[10.5px] text-muted-foreground tabular-nums @xl/main:block"
                  >
                    <CountryCount tools={tools}>{(count) => count}</CountryCount>
                  </span>
                  <span className="sr-only">
                    <CountryCount tools={tools}>{labels.tools}</CountryCount>
                  </span>
                </Link>
              );
            })}
          </div>
        ))}
      </div>
      <div aria-hidden className="mx-[2%] flex h-3 justify-between">
        <span className="w-6 border-x border-b border-current" />
        <span className="w-6 border-x border-b border-current" />
      </div>
      <div aria-hidden className="-mx-[5%] border-t border-dashed border-current opacity-45" />
    </div>
  );
}
