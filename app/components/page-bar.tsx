import type { ReactNode, Ref } from "react";
import { Link } from "react-router";
import { ArrowLeftBoldIcon, CheckIcon, ChevronRightIcon, LockKeyholeIcon, WifiOffIcon } from "~/components/icons";
import { Tip } from "~/components/ui/tooltip";
import { useMessages } from "~/i18n/context";

const swap = "col-start-1 row-start-1 size-[18px] transition duration-200 ease-out motion-reduce:transition-none";

export type Offline = "now" | "first-use";

export function PageBar({
  back,
  backLabel,
  backIcon,
  actions,
  slot,
  onDevice = true,
  offline,
  children,
}: {
  back?: string;
  backLabel: string;
  backIcon: (className: string) => ReactNode;
  actions?: ReactNode;
  slot?: Ref<HTMLDivElement>;
  onDevice?: boolean;
  offline?: Offline;
  children: ReactNode;
}) {
  const t = useMessages().app;
  return (
    <header className="group/page-bar flex min-h-14 shrink-0 flex-wrap items-center gap-x-2 gap-y-2 border-b px-(--gutter) py-2">
      {back && <nav aria-label={t.nav.breadcrumb} className="flex shrink-0 items-center gap-1">
        <Link
          to={back}
          prefetch="intent"
          viewTransition
          title={backLabel}
          className="group/back grid h-8 w-11 place-items-center overflow-hidden rounded-md border border-foreground/[0.11] text-foreground/80 transition-colors duration-200 outline-none hover:border-foreground/25 hover:bg-foreground/[0.03] hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
        >
          {backIcon(
            `${swap} group-hover/back:-translate-x-2.5 group-hover/back:opacity-0 group-focus-visible/back:-translate-x-2.5 group-focus-visible/back:opacity-0`,
          )}
          <ArrowLeftBoldIcon
            aria-hidden
            className={`${swap} translate-x-2.5 opacity-0 group-hover/back:translate-x-0 group-hover/back:opacity-100 group-focus-visible/back:translate-x-0 group-focus-visible/back:opacity-100`}
          />
          <span className="sr-only">{backLabel}</span>
        </Link>
        <ChevronRightIcon aria-hidden className="size-3.5 text-foreground/30" />
      </nav>}
      {children}
      {slot && <div ref={slot} className="flex min-w-0 flex-1 empty:hidden @max-4xl/main:order-last @max-4xl/main:basis-full" />}
      <div className="ml-auto flex shrink-0 items-center gap-1 pl-3">
        <span aria-hidden className="mr-2 hidden h-5 w-px bg-border @4xl/main:group-has-[[data-canvas-bar]]/page-bar:block" />
        {actions}
        {onDevice && (
          <Tip label={offline === "now" ? t.frame.localHint.now : offline === "first-use" ? t.frame.localHint.firstUse : t.frame.localHint.page} describes>
            <span
              tabIndex={0}
              className="flex h-8 cursor-default items-center gap-1.5 rounded-md px-1.5 text-[12.5px] text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/20 max-sm:hidden offline:hidden"
            >
              <LockKeyholeIcon aria-hidden className="size-3.5" />
              <span className="group-has-[[data-canvas-bar]]/page-bar:sr-only">{t.frame.local}</span>
            </span>
          </Tip>
        )}
        {offline === "now" ? (
          <span className="hidden items-center gap-1.5 px-1 text-[12.5px] font-medium text-success offline:flex">
            <CheckIcon aria-hidden className="size-3.5" />
            <span className="max-sm:sr-only">{t.trust.offline}</span>
          </span>
        ) : (
          <span className="hidden items-center gap-1.5 px-1 text-[12.5px] text-muted-foreground offline:flex">
            <WifiOffIcon aria-hidden className="size-3.5" />
            <span className="max-sm:sr-only">{t.offline}</span>
          </span>
        )}
      </div>
    </header>
  );
}
