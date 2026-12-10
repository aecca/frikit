import { cn } from "cn";
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { Ask } from "~/components/ask";
import { ArrowUpIcon } from "~/components/icons";
import { Kit } from "~/components/kit";
import { Recipes } from "~/components/recipes";
import { useMessages } from "~/i18n/context";
import { useEntrance } from "~/lib/entrance";
import { followPointer } from "~/lib/pet";

function usePassed(target: RefObject<HTMLElement | null>) {
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    const element = target.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setPassed(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, [target]);
  return passed;
}

export function Hero() {
  const t = useMessages().home.ask;
  const composer = useRef<HTMLDivElement>(null);
  const passed = usePassed(composer);
  const enters = useEntrance();

  function backToAsk() {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: still ? "auto" : "smooth" });
    composer.current?.querySelector("input")?.focus({ preventScroll: true });
  }

  return (
    <section onPointerMove={followPointer} className="grid grid-cols-[minmax(0,1fr)] justify-items-center px-5 pt-[clamp(3.5rem,12vh,7rem)] text-center">
      <h1 className="text-[1.875rem] leading-[1.15] font-normal tracking-[-0.03em] text-balance @xl/main:text-[2.625rem]">
        <span className={cn(enters && "rise", "block")}>{t.title}</span>
        <span className={cn(enters && "rise", "block text-muted-foreground")} style={{ "--d": "90ms" } as CSSProperties}>
          {t.lead}
        </span>
      </h1>
      <div ref={composer} className={cn(enters && "rise", "mt-8 grid w-full justify-items-center")} style={{ "--d": "180ms" } as CSSProperties}>
        <Ask />
      </div>
      <Recipes className={cn(enters && "rise", "mt-10")} style={{ "--d": "240ms" } as CSSProperties} />
      <Kit className="mt-[clamp(4.5rem,11vh,6.5rem)]" />
      {passed && (
        <button
          type="button"
          onClick={backToAsk}
          className="fixed bottom-5 left-1/2 z-30 inline-flex h-10 w-max -translate-x-1/2 animate-in items-center gap-2 rounded-md bg-foreground pr-4 pl-3.5 text-[14px] text-background shadow-[0_10px_30px_-10px_oklch(0_0_0/45%)] duration-200 fade-in-0 slide-in-from-bottom-2 md:left-[calc(50%+7.5rem)] md:rail:left-[calc(50%+1.875rem)] motion-reduce:animate-none"
        >
          <ArrowUpIcon className="size-4" />
          {t.title}
        </button>
      )}
    </section>
  );
}
