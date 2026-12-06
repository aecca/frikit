import { CircleCheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { categoryPath, htmlLang } from "~/lib/paths";
import { useNumberLocale } from "~/lib/numbers";
import { groups, toolById, toolHref } from "~/lib/registry";
import type { Category, ToolId, ToolInfo } from "~/lib/types";

const picks: Record<Category, ToolId[]> = {
  pdf: ["pdf-editor", "pdf-merge", "pdf-compress"],
  images: ["image-compress", "remove-background", "heic-to-jpg"],
  media: ["video-compress", "video-to-mp3", "audio-transcribe"],
  text: ["markdown-latex", "word-counter", "image-to-text"],
  data: ["table-viewer", "zip-files", "csv-json"],
  calculators: ["percentage", "vat-calculator", "loan-calculator"],
  documents: ["number-to-words", "ruc", "curp"],
  generators: ["qr-code", "qr-scanner", "password-generator"],
  dev: ["json-formatter", "jwt-decoder", "regex-tester"],
};

const qrPath = "M0 0.5h7m3 0h1m2 0h1m4 0h7M0 1.5h1m5 0h1m1 0h1m1 0h1m7 0h1m5 0h1M0 2.5h1m1 0h3m1 0h1m1 0h2m2 0h1m2 0h1m2 0h1m1 0h3m1 0h1M0 3.5h1m1 0h3m1 0h1m1 0h1m2 0h2m1 0h1m3 0h1m1 0h3m1 0h1M0 4.5h1m1 0h3m1 0h1m2 0h3m1 0h1m2 0h1m1 0h1m1 0h3m1 0h1M0 5.5h1m5 0h1m2 0h1m3 0h2m1 0h1m1 0h1m5 0h1M0 6.5h7m1 0h1m1 0h1m1 0h1m1 0h1m1 0h1m1 0h7M8 7.5h1m1 0h2m1 0h1M0 8.5h1m5 0h1m1 0h1m3 0h1m1 0h2m1 0h2m2 0h3M0 9.5h3m1 0h2m2 0h5m1 0h2m1 0h1m1 0h5M3 10.5h2m1 0h1m1 0h1m2 0h1m3 0h1m2 0h1m1 0h2m1 0h2M0 11.5h1m1 0h1m2 0h1m2 0h2m2 0h1m1 0h3m2 0h1m1 0h1m2 0h1M2 12.5h1m1 0h3m4 0h1m1 0h2m1 0h1m1 0h2m4 0h1M0 13.5h2m7 0h1m2 0h4m3 0h1m3 0h1M0 14.5h1m1 0h1m2 0h2m2 0h2m2 0h3m3 0h3m1 0h2M0 15.5h1m2 0h1m3 0h4m1 0h3m2 0h3m1 0h2m1 0h1M0 16.5h1m1 0h1m1 0h5m1 0h1m1 0h1m1 0h7m1 0h1M8 17.5h1m1 0h1m4 0h2m3 0h1M0 18.5h7m2 0h1m2 0h3m1 0h1m1 0h1m1 0h1m3 0h1M0 19.5h1m5 0h1m2 0h3m2 0h3m3 0h1M0 20.5h1m1 0h3m1 0h1m3 0h2m3 0h6m1 0h1m1 0h1M0 21.5h1m1 0h3m1 0h1m2 0h1m2 0h2m1 0h4m4 0h2M0 22.5h1m1 0h3m1 0h1m3 0h1m2 0h4m4 0h2m1 0h1M0 23.5h1m5 0h1m3 0h1m1 0h2m2 0h1m2 0h2m3 0h1M0 24.5h7m1 0h1m1 0h4m2 0h1m4 0h1m2 0h1";

const wave = Array.from({ length: 34 }, (_, index) => {
  const envelope = Math.sin((index / 34) * Math.PI) * 0.7 + 0.3;
  const noise = (Math.sin(index * 12.9898) * 43758.5453) % 1;
  return Math.max(3, Math.round((0.25 + Math.abs(noise) * 0.75) * envelope * 36));
});

const numberFormats = new Map<string, Intl.NumberFormat>();
const regionNames = new Map<string, Intl.DisplayNames>();

function formatTwoDecimals(locale: string, value: number) {
  let format = numberFormats.get(locale);
  if (!format) {
    format = new Intl.NumberFormat(locale, { minimumFractionDigits: 2 });
    numberFormats.set(locale, format);
  }
  return format.format(value);
}

function regionName(locale: string, code: string) {
  let names = regionNames.get(locale);
  if (!names) {
    names = new Intl.DisplayNames(locale, { type: "region" });
    regionNames.set(locale, names);
  }
  return names.of(code);
}

export function Wave({ range, played = 0, className }: { range?: [number, number]; played?: number; className?: string }) {
  const bars = range ? wave.slice(range[0], range[1]) : wave;
  return (
    <svg viewBox={`0 0 ${bars.length * 5} 40`} preserveAspectRatio="none" aria-hidden className={className}>
      {bars.map((height, index) => (
        <rect
          key={index}
          x={index * 5}
          y={(40 - height) / 2}
          width="3"
          height={height}
          rx="1.5"
          className={index < played ? "fill-foreground" : "fill-foreground/20"}
        />
      ))}
    </svg>
  );
}

export function PageSheet({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 80" aria-hidden className={className}>
      <rect width="60" height="80" rx="3" className="fill-card" />
      <rect x="7" y="8" width="30" height="5" rx="1.5" className="fill-foreground/70" />
      <rect x="7" y="19" width="46" height="18" rx="2" className="fill-brand/70" />
      {[43, 49, 55, 61, 67].map((y, index) => (
        <rect key={y} x="7" y={y} width={index === 4 ? 28 : 46} height="2.5" rx="1.25" className="fill-foreground/15" />
      ))}
    </svg>
  );
}

function Visual({ category }: { category: Category }) {
  const lang = useLang();
  const messages = useMessages();
  const sample = messages.home.textSample;
  const locale = useNumberLocale(lang);
  switch (category) {
    case "pdf":
      return (
        <div className="relative size-full">
          <PageSheet className="absolute top-4 left-1/2 w-14 -translate-x-[88%] -rotate-8 drop-shadow-md" />
          <PageSheet className="absolute top-4 left-1/2 w-14 -translate-x-[12%] rotate-9 drop-shadow-md" />
          <PageSheet className="absolute top-4 left-1/2 w-14 -translate-x-1/2 drop-shadow-md" />
          <span className="absolute right-2 bottom-2 rounded-md border bg-card px-1.5 py-0.5 text-[11.5px] font-medium tabular-nums">
            12.8 MB → 256 KB
          </span>
        </div>
      );
    case "images":
      return (
        <div className="grid size-full grid-cols-2">
          <div className="grid place-items-end justify-center bg-linear-to-b from-sky-300 to-emerald-200 dark:from-sky-800 dark:to-emerald-900">
            <span className="mb-[-12%] size-20 rounded-full bg-brand" />
          </div>
          <div className="grid place-items-end justify-center bg-[repeating-conic-gradient(var(--muted)_0_25%,var(--card)_0_50%)] bg-size-[12px_12px]">
            <span className="mb-[-12%] size-20 rounded-full bg-brand" />
          </div>
        </div>
      );
    case "media":
      return (
        <div className="flex w-[82%] flex-col gap-2">
          <Wave played={15} className="h-11 w-full" />
          <span className="text-right text-[11.5px] text-muted-foreground tabular-nums">0:06 / 0:14</span>
        </div>
      );
    case "text":
      return (
        <div className="px-4 text-[13.5px]">
          <p>
            {sample.sentence[0]}
            <s className="text-destructive">{sample.before}</s> <ins className="font-medium text-success no-underline">{sample.after}</ins>
            {sample.sentence[1]}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{sample.stats}</p>
        </div>
      );
    case "data":
      return (
        <div className="grid w-[82%] grid-cols-3 gap-px overflow-hidden rounded-md border bg-border text-[11px] tabular-nums">
          <span className="bg-side px-2 py-1 font-medium">ID</span>
          <span className="bg-side px-2 py-1 font-medium">CSV</span>
          <span className="bg-side px-2 py-1 font-medium">XLSX</span>
          <span className="bg-card px-2 py-1 text-muted-foreground">01</span>
          <span className="bg-card px-2 py-1">1 240</span>
          <span className="bg-card px-2 py-1 text-success">OK</span>
          <span className="bg-card px-2 py-1 text-muted-foreground">02</span>
          <span className="bg-card px-2 py-1">890</span>
          <span className="bg-card px-2 py-1 text-success">OK</span>
        </div>
      );
    case "calculators":
      return (
        <Figure label="18 %" detail={`${formatTwoDecimals(locale, 1000)} + ${formatTwoDecimals(locale, 180)}`}>
          {formatTwoDecimals(locale, 1180)}
        </Figure>
      );
    case "documents":
      return (
        <Figure
          label="RUC"
          detail={
            <span className="flex items-center gap-1 font-medium text-success">
              <CircleCheckIcon aria-hidden className="size-3.5" />
              {messages.components.documentChecker.valid} · {regionName(htmlLang[lang], "PE")}
            </span>
          }
        >
          20601234565
        </Figure>
      );
    case "generators":
      return (
        <div className="flex flex-col items-center gap-1">
          <svg viewBox="0 0 25 25" shapeRendering="crispEdges" aria-hidden className="size-16">
            <path d={qrPath} className="stroke-foreground" />
          </svg>
          <span className="text-xs text-muted-foreground">frikit.app</span>
        </div>
      );
    case "dev":
      return (
        <pre className="font-mono text-[12.5px] leading-normal">
          {"{\n  "}
          <span className="text-muted-foreground">"id"</span>
          {": 1042,\n  "}
          <span className="text-muted-foreground">"paid"</span>
          {": true\n}"}
        </pre>
      );
  }
}

function Figure({ label, detail, children }: { label: string; detail: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-0.5 tabular-nums">
      <span className="text-xs text-muted-foreground">{label}</span>
      <b className="text-[22px] font-semibold tracking-[-0.02em]">{children}</b>
      <span className="text-xs text-muted-foreground">{detail}</span>
    </div>
  );
}

export function CategoryTiles() {
  const lang = useLang();
  const messages = useMessages();
  return (
    <div className="grid grid-cols-2 gap-2.5 @2xl/main:grid-cols-3 @5xl/main:grid-cols-4">
      {groups.map((group) => {
        const featuredIds = new Set(picks[group.category]);
        const featured = picks[group.category].map(toolById);
        const rest = group.tools.filter((tool) => !featuredIds.has(tool.id));
        return (
          <section key={group.category} id={group.category} className="flex scroll-mt-20 flex-col rounded-[14px] border bg-card p-3.5 max-sm:p-3">
            <h3 className="mb-2.5 flex items-baseline justify-between font-semibold">
              <Link
                to={categoryPath(lang, group.category)}
                prefetch="intent"
                className="transition-colors hover:text-brand"
              >
                {messages.app.categories[group.category]}
              </Link>
              <span className="text-[12.5px] font-normal text-muted-foreground tabular-nums">{group.tools.length}</span>
            </h3>
            <div aria-hidden className="relative mb-2.5 grid h-28 place-items-center overflow-hidden rounded-[10px] bg-background max-sm:h-24">
              <Visual category={group.category} />
            </div>
            <ToolLinks tools={featured} />
            {rest.length > 0 && (
              <details className="group/more">
                <summary className="mt-1 cursor-pointer list-none py-1 text-[13px] text-muted-foreground transition-colors select-none hover:text-foreground group-open/more:hidden [&::-webkit-details-marker]:hidden">
                  {messages.home.showAll(group.tools.length)}
                </summary>
                <ToolLinks tools={rest} />
              </details>
            )}
          </section>
        );
      })}
    </div>
  );

}

function ToolLinks({ tools }: { tools: ToolInfo[] }) {
  const lang = useLang();
  const messages = useMessages();
  return (
    <ul className="flex flex-col">
      {tools.map((tool) => (
        <li key={tool.id}>
          <Link
            to={toolHref(tool, lang)}
            prefetch="intent"
            className="-mx-1.5 flex h-8 items-center gap-2 rounded-md px-1.5 text-[13.5px] transition-colors hover:bg-accent"
          >
            <ToolIcon node={tool.icon} className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{messages.tools[tool.id].name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
