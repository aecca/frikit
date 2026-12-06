import { FileInputTrigger } from "@ui-sdk/react/file-input";
import { ChevronRightIcon, UploadIcon } from "lucide-react";
import { cn } from "cn";
import type { PointerEvent, ReactNode } from "react";
import { PageSheet, Wave } from "~/components/category-tiles";
import { PetMark } from "~/components/logo";
import { ToolIcon } from "~/components/tool-icon";
import { useMessages } from "~/i18n/context";
import { toolById, tools, toolsTaking } from "~/lib/registry";
import type { ToolId } from "~/lib/types";

const demos: { kind: "pdf" | "image" | "audio"; ids: ToolId[]; hinted: ToolId; thumb: ReactNode }[] = [
  {
    kind: "pdf",
    ids: ["pdf-compress", "pdf-protect", "pdf-sign", "pdf-to-images"],
    hinted: "pdf-compress",
    thumb: <PageSheet className="w-full" />,
  },
  {
    kind: "image",
    ids: ["heic-to-jpg", "remove-background", "image-compress", "image-metadata"],
    hinted: "image-metadata",
    thumb: (
      <span className="grid size-full place-items-end justify-center bg-linear-to-b from-sky-300 to-emerald-200 dark:from-sky-800 dark:to-emerald-900">
        <span className="mb-[-20%] size-8 rounded-full bg-brand" />
      </span>
    ),
  },
  {
    kind: "audio",
    ids: ["audio-transcribe", "audio-denoise", "audio-convert", "audio-trim"],
    hinted: "audio-transcribe",
    thumb: <Wave range={[10, 19]} className="h-5 w-7" />,
  },
];

function look(event: PointerEvent<HTMLElement>) {
  const eyes = event.currentTarget.querySelector("[data-eyes]")?.getBoundingClientRect();
  if (!eyes) return;
  const dx = event.clientX - (eyes.left + eyes.width / 2);
  const dy = event.clientY - (eyes.top + eyes.height / 2);
  const length = Math.hypot(dx, dy) || 1;
  const reach = Math.min(1, length / 240) * 2.2;
  event.currentTarget.style.setProperty("--look-x", `${(dx / length) * reach}px`);
  event.currentTarget.style.setProperty("--look-y", `${(dy / length) * reach}px`);
}

export function Hero() {
  const messages = useMessages();
  const t = messages.home;
  return (
    <section
      onPointerMove={look}
      className="glow grid items-center gap-10 overflow-hidden rounded-2xl px-6 py-7 transition-shadow group-data-dragging/drop:shadow-[inset_0_0_0_2px_var(--foreground)] @xl/main:px-10 @xl/main:py-10 @4xl/main:grid-cols-[minmax(0,1fr)_22.5rem] @4xl/main:px-12 @4xl/main:py-11 @6xl/main:grid-cols-[minmax(0,1fr)_23.75rem]"
    >
      <div>
        <span data-eyes className="mb-6 block w-fit">
          <PetMark watching className="size-14 drop-shadow-[0_6px_14px_oklch(0.5_0.15_45/25%)] sm:size-15" />
        </span>
        <h1 className="max-w-xl text-[2.05rem] leading-[1.04] font-semibold tracking-[-0.035em] text-balance @xl/main:text-[2.6rem] @6xl/main:text-[2.875rem]">
          {t.hero.title}
          <span className="block text-foreground/50">{t.hero.subtitle}</span>
        </h1>
        <p className="mt-4 max-w-[29rem] text-[15.5px] text-pretty text-foreground/72">{t.hero.body(tools.length)}</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <FileInputTrigger className="inline-flex h-11 items-center gap-2 rounded-full bg-foreground px-5 font-medium text-background transition-opacity hover:opacity-90 max-sm:w-full max-sm:justify-center">
            <UploadIcon aria-hidden className="size-[17px]" />
            {messages.app.chooseFile}
          </FileInputTrigger>
          <span className="text-sm text-foreground/60 max-sm:hidden">{t.hero.paste}</span>
        </div>
      </div>
      <div aria-hidden className="relative h-80 w-full max-w-md justify-self-center @4xl/main:max-w-none">
        <div className="absolute inset-0 translate-y-4 scale-92 rounded-[18px] bg-card/55" />
        <div className="absolute inset-0 translate-y-2 scale-96 rounded-[18px] bg-card/80" />
        {demos.map((demo, index) => (
          <DemoCard key={demo.kind} demo={demo} index={index} />
        ))}
      </div>
    </section>
  );
}

function DemoCard({ demo, index }: { demo: (typeof demos)[number]; index: number }) {
  const messages = useMessages();
  const t = messages.home.demo;
  const sample = t[demo.kind];
  return (
    <div
      style={{ animationDelay: `${[0, -6.4, -3.2][index]}s` }}
      className={cn(
        "absolute inset-0 animate-[deal_9.6s_linear_infinite] rounded-[18px] bg-card p-4 opacity-0 shadow-[0_1px_2px_oklch(0_0_0/6%),0_18px_40px_-16px_oklch(0.45_0.12_45/35%)] motion-reduce:animate-none",
        index === 0 ? "motion-reduce:opacity-100" : "motion-reduce:hidden",
      )}
    >
      <div className="flex items-center gap-3 border-b pb-3.5">
        <span className="grid h-13 w-10.5 shrink-0 place-items-center overflow-hidden rounded-[7px] border bg-background">{demo.thumb}</span>
        <span className="flex flex-col">
          <b className="font-semibold">{sample.name}</b>
          <span className="text-[13px] text-muted-foreground">{sample.meta}</span>
        </span>
      </div>
      <p className="mx-1 mt-3 mb-1 text-xs text-muted-foreground">{t.canDo}</p>
      <ul>
        {demo.ids.map((id) => {
          const tool = toolById(id);
          return (
            <li key={id} className="flex h-10 items-center gap-2.5 rounded-[10px] px-2 first:bg-background">
              <ToolIcon node={tool.icon} className="size-[18px] shrink-0 text-muted-foreground" />
              <span className="flex-1 truncate font-medium">{messages.tools[id].name}</span>
              {id === demo.hinted && <span className="text-[12.5px] text-muted-foreground">{sample.hint}</span>}
              <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground/70" />
            </li>
          );
        })}
      </ul>
      <p className="mx-2 mt-2 text-[12.5px] text-muted-foreground">{t.more(toolsTaking(demo.kind).length - demo.ids.length)}</p>
    </div>
  );
}
