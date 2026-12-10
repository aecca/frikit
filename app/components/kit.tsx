import { cn } from "cn";
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { CountryCount } from "~/components/country-count";
import { DeskCat } from "~/components/pet-cat";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { useHubLabels } from "~/i18n/hub";
import { categoryPath } from "~/lib/paths";
import { tone } from "~/lib/tone";
import { groups } from "~/lib/registry";
import type { Category } from "~/lib/types";

const rows: { depth: string; drawers: [Category, number][] }[] = [
  { depth: "min-h-[4.25rem] @xl/main:min-h-[4.75rem]", drawers: [["pdf", 1.3], ["images", 1], ["media", 1.15]] },
  { depth: "min-h-[4.75rem] @xl/main:min-h-[5.25rem]", drawers: [["text", 0.9], ["data", 1.3], ["calculators", 1.05]] },
  { depth: "min-h-[5rem] @xl/main:min-h-[5.75rem]", drawers: [["documents", 1.1], ["generators", 1], ["dev", 1.2]] },
];

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

function Plant() {
  return (
    <svg
      aria-hidden
      data-prop
      viewBox="0 0 64 72"
      style={delay(700)}
      className="rise absolute bottom-[calc(100%-0.3rem)] left-[7%] w-12 overflow-visible @xl/main:w-14"
    >
      <path d="M31 46C25 34 13 30 6 33C9 43 20 49 31 46Z" fill="oklch(0.66 0.14 150)" />
      <path d="M33 46C38 33 50 27 58 29C56 40 45 48 33 46Z" fill="oklch(0.6 0.14 152)" />
      <path d="M32 47C27 31 30 16 36 8C42 19 40 35 32 47Z" fill="oklch(0.72 0.15 146)" />
      <path d="M32 46V30" stroke="oklch(0.5 0.12 150)" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M16 46H48L44.5 70H19.5Z" fill="oklch(0.7 0.12 42)" />
      <rect x="14" y="44" width="36" height="7" rx="3.5" fill="oklch(0.64 0.13 40)" />
    </svg>
  );
}

function Books() {
  return (
    <svg aria-hidden data-prop viewBox="0 0 56 56" style={delay(740)} className="rise absolute bottom-[calc(100%-0.3rem)] left-[20%] w-10 overflow-visible @xl/main:w-12">
      <rect x="4" y="14" width="11" height="42" rx="2.5" className="fill-(--tone-text)" />
      <rect x="17" y="6" width="12" height="50" rx="2.5" className="fill-(--tone-images)" />
      <rect x="36" y="12" width="11" height="44" rx="2.5" transform="rotate(14 41.5 56)" className="fill-(--tone-dev)" />
      <path d="M7.5 22H11.5M20.5 14H25.5M20.5 18H25.5" stroke="white" strokeOpacity=".7" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Kit({ className }: { className?: string }) {
  const lang = useLang();
  const t = useMessages().app;
  const labels = useHubLabels();
  const listed = new Map(groups.map((group) => [group.category, group.tools]));
  return (
    <div style={delay(280)} className={cn("rise relative w-full max-w-[46rem] [container-type:inline-size]", className)}>
      <Plant />
      <Books />
      <DeskCat style={{ "--d": "760ms", "--land": "1.1s" } as CSSProperties} />
      <div
        aria-hidden
        className="relative z-[1] -mx-[2.5%] h-4 rounded-[7px] bg-desk shadow-[0_3px_4px_-2px_oklch(0.2_0.01_50/20%)] @xl/main:h-[1.125rem]"
      />
      <div className="mx-[1.5%] grid gap-1.5 rounded-b-[20px] bg-cabinet p-1.5 @sm/main:gap-2 @sm/main:p-2">
        {rows.map((row, rowIndex) => (
          <div
            key={row.drawers[0][0]}
            className={cn("grid gap-1.5 @sm/main:gap-2", row.depth)}
            style={{ gridTemplateColumns: row.drawers.map(([, width]) => `minmax(0,${width}fr)`).join(" ") }}
          >
            {row.drawers.map(([category], column) => {
              const tools = listed.get(category) ?? [];
              const order = delay(380 + (rowIndex * 3 + column) * 40);
              return (
                <Link
                  viewTransition
                  key={category}
                  to={categoryPath(lang, category)}
                  prefetch="intent"
                  style={tone(category)}
                  className="drawer min-w-0 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="drawer-front grid min-w-0 place-content-center justify-items-center px-1 py-3 motion-reduce:transition-none @sm/main:px-1.5 @lg/main:px-2">
                    <span style={order} className="rise grid min-w-0 justify-items-center gap-2">
                      <span aria-hidden className="drawer-pull w-6 @sm/main:w-7" />
                      <ToolIcon category={category} className="drawer-icon size-4 @lg/main:size-5" />
                      <span className="max-w-full text-center text-[11px] leading-[1.15] font-medium text-balance text-foreground @sm/main:text-[12px] @lg/main:text-[13px] @xl/main:text-[14px]">
                        {t.categories[category]}
                      </span>
                    </span>
                    <span
                      aria-hidden
                      style={order}
                      className="rise absolute top-1.5 right-2.5 hidden text-[11px] font-medium text-muted-foreground tabular-nums @xl/main:block"
                    >
                      <CountryCount tools={tools}>{(count) => count}</CountryCount>
                    </span>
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
      <div aria-hidden className="mx-[6%] flex h-4 justify-between">
        <span className="w-[7px] rounded-b-[4px] bg-cabinet-leg" />
        <span className="w-[7px] rounded-b-[4px] bg-cabinet-leg" />
      </div>
      <div aria-hidden className="mx-auto mt-0.5 h-2.5 w-[90%] rounded-[50%] bg-foreground/[0.06]" />
    </div>
  );
}
