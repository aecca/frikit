import type { PointerEvent } from "react";
import { Ask } from "~/components/ask";
import { PetMark } from "~/components/logo";
import { useMessages } from "~/i18n/context";
import { tools } from "~/lib/registry";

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
  const t = useMessages().home.ask;
  return (
    <section
      onPointerMove={look}
      className="glow grid justify-items-center overflow-hidden rounded-2xl px-5 pt-9 pb-7 text-center transition-shadow group-data-dragging/drop:shadow-[inset_0_0_0_2px_var(--foreground)] @xl/main:px-10 @xl/main:pt-12 @xl/main:pb-9"
    >
      <span data-eyes className="mb-5 block">
        <PetMark watching className="size-13 drop-shadow-[0_6px_14px_oklch(0.5_0.15_45/25%)] sm:size-14" />
      </span>
      <h1 className="text-[2rem] leading-[1.05] font-semibold tracking-[-0.035em] text-balance @xl/main:text-[2.5rem]">{t.title}</h1>
      <p className="mt-3 mb-7 max-w-lg text-[15.5px] text-pretty text-foreground/70">{t.body(tools.length)}</p>
      <Ask />
    </section>
  );
}
