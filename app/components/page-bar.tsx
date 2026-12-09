import type { ReactNode } from "react";
import { Link } from "react-router";
import { ArrowLeftBoldIcon, ChevronRightIcon, LockKeyholeIcon, WifiOffIcon } from "~/components/icons";
import { useMessages } from "~/i18n/context";

const swap = "col-start-1 row-start-1 size-[18px] transition duration-200 ease-out motion-reduce:transition-none";

export function PageBar({
  back,
  backLabel,
  backIcon,
  actions,
  onDevice = true,
  children,
}: {
  back?: string;
  backLabel: string;
  backIcon: (className: string) => ReactNode;
  actions?: ReactNode;
  onDevice?: boolean;
  children: ReactNode;
}) {
  const t = useMessages().app;
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-(--gutter)">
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
      <div className="ml-auto flex shrink-0 items-center gap-1 pl-3">
        {actions}
        {onDevice && (
          <span className="flex items-center gap-1.5 px-1 text-[12.5px] text-muted-foreground max-sm:hidden offline:hidden">
            <LockKeyholeIcon aria-hidden className="size-3.5" />
            {t.frame.local}
          </span>
        )}
        <span className="hidden items-center gap-1.5 px-1 text-[12.5px] text-muted-foreground offline:flex">
          <WifiOffIcon aria-hidden className="size-3.5" />
          <span className="max-sm:sr-only">{t.offline}</span>
        </span>
      </div>
    </header>
  );
}
