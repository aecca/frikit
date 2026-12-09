import { cn } from "cn";
import { useSyncExternalStore, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { GitHubMark } from "~/components/github-mark";
import { CoffeeIcon, DownloadIcon, KeyboardIcon, MoonIcon, PanelLeftIcon, SearchIcon, SunIcon, XIcon } from "~/components/icons";
import { LocaleMenu } from "~/components/locale-menu";
import { Logo } from "~/components/logo";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { install, useInstall } from "~/lib/install";
import { useMac } from "~/lib/keyboard";
import { categoryPath, homePath, sitePageAt, sitePagePath, type Localized } from "~/lib/paths";
import { kept } from "~/lib/place";
import { coffeeUrl, repoUrl } from "~/lib/project";
import { groups, toolById, toolHref } from "~/lib/registry";
import { useShelf } from "~/lib/shelf";
import { toggleColorScheme } from "~/lib/theme";
import { preloadToolUi } from "~/lib/tool-ui";
import type { Category, ToolId, ToolInfo } from "~/lib/types";

const row =
  "group/row flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[14.5px] text-foreground/70 outline-none transition-colors duration-150 hover:bg-foreground/[0.045] hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20 aria-[current=page]:bg-card aria-[current=page]:shadow-raise aria-[current=page]:font-medium aria-[current=page]:text-foreground md:rail:mx-auto md:rail:size-9 md:rail:justify-center md:rail:px-0";

const rowIcon =
  "size-[18px] shrink-0 text-foreground/50 transition-colors duration-150 group-hover/row:text-foreground/85 group-aria-[current=page]/row:text-foreground";

const quiet =
  "grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground";

const pill =
  "inline-flex h-8 items-center gap-2 rounded-md border border-foreground/[0.09] bg-background px-3 text-[13px] text-foreground/80 transition-colors outline-none hover:border-foreground/20 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20";

const footerLink =
  "rounded-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/20 aria-[current=page]:text-foreground";

const railKey = "frikit:sidebar";

function subscribeRail(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sidebar"] });
  return () => observer.disconnect();
}

function useRail() {
  return useSyncExternalStore(subscribeRail, () => document.documentElement.dataset.sidebar === "rail", () => false);
}

function setRail(rail: boolean) {
  const root = document.documentElement;
  if (rail) root.dataset.sidebar = "rail";
  else delete root.dataset.sidebar;
  try {
    if (rail) kept().setItem(railKey, "rail");
    else kept().removeItem(railKey);
  } catch {
    return;
  }
}

function Section({ label, children, personal = false }: { label: string; children: ReactNode; personal?: boolean }) {
  return (
    <div className={cn(personal && "md:rail:hidden")}>
      <p className="px-2 pt-6 pb-1.5 text-[12px] text-muted-foreground/75 md:rail:hidden">{label}</p>
      <hr className="mx-3 my-3 hidden border-foreground/10 md:rail:block" />
      <ul className="grid grid-cols-1 gap-px">{children}</ul>
    </div>
  );
}

function ToolRow({ id, current, onClose }: { id: ToolId; current: boolean; onClose: () => void }) {
  const lang = useLang();
  const name = useMessages().tools[id].name;
  return (
    <li>
      <Link
        viewTransition
        to={toolHref(toolById(id), lang)}
        aria-current={current ? "page" : undefined}
        onClick={onClose}
        onPointerEnter={() => preloadToolUi(id)}
        onFocus={() => preloadToolUi(id)}
        className={row}
      >
        <ToolIcon tool={toolById(id)} className={rowIcon} />
        <span className="truncate">{name}</span>
      </Link>
    </li>
  );
}

export function Sidebar({
  current,
  currentCategory,
  atHome,
  alternates,
  open,
  onClose,
  onSearch,
  onShortcuts,
}: {
  current?: ToolInfo;
  currentCategory?: Category;
  atHome: boolean;
  alternates: Localized<string>;
  open: boolean;
  onClose: () => void;
  onSearch: () => void;
  onShortcuts: () => void;
}) {
  const lang = useLang();
  const t = useMessages().app;
  const mac = useMac();
  const rail = useRail();
  const { starred, recent } = useShelf();
  const starredSet = new Set(starred);
  const recentIds = recent
    .filter((visit) => !starredSet.has(visit.id))
    .slice(0, 4)
    .map((visit) => visit.id);
  const railLabel = rail ? t.nav.expand : t.nav.collapse;
  const installing = useInstall();
  const here = sitePageAt(lang, useLocation().pathname);
  const pageLinks = [
    { page: "privacy", label: t.privacyShort },
    { page: "settings", label: t.settings },
    { page: "credits", label: t.creditsShort },
  ] as const;

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label={t.nav.closeMenu}
          onClick={onClose}
          className="fixed inset-0 z-40 animate-in bg-black/25 duration-200 fade-in-0 md:hidden"
        />
      )}
      <aside
        id="sidebar"
        className={cn(
          "flex flex-col overflow-x-hidden overflow-y-auto overscroll-contain bg-canvas px-3 pt-4 [scrollbar-width:thin]",
          "md:sticky md:top-0 md:h-dvh md:rail:px-2",
          open ? "fixed inset-y-0 left-0 z-50 w-[min(18rem,86vw)] animate-in duration-200 slide-in-from-left-4 max-md:shadow-xl" : "max-md:hidden",
        )}
      >
        <div className="flex shrink-0 items-center justify-between pb-5 pl-1.5 md:rail:flex-col md:rail:gap-3 md:rail:pl-0">
          <Link viewTransition to={homePath(lang)} aria-label="frikit" onClick={onClose} className="rounded-md">
            <Logo />
          </Link>
          <div className="flex items-center gap-0.5 max-md:hidden">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-keyshortcuts="?"
              onClick={onShortcuts}
              onPointerEnter={() => void import("~/components/shortcuts-dialog")}
              onFocus={() => void import("~/components/shortcuts-dialog")}
              title={`${t.shortcuts} (?)`}
              className={cn(quiet, "md:rail:hidden")}
            >
              <KeyboardIcon className="size-[18px]" />
              <span className="sr-only">{t.shortcuts}</span>
            </button>
            <button
              type="button"
              aria-label={railLabel}
              title={railLabel}
              aria-expanded={!rail}
              aria-controls="sidebar"
              onClick={() => setRail(!rail)}
              className={quiet}
            >
              <PanelLeftIcon className="size-[18px]" />
            </button>
          </div>
          <button type="button" aria-label={t.nav.closeMenu} onClick={onClose} className={cn(quiet, "size-9 md:hidden")}>
            <XIcon className="size-[18px]" />
          </button>
        </div>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-keyshortcuts="Meta+K Control+K"
          onPointerEnter={() => void import("~/components/tool-palette")}
          onFocus={() => void import("~/components/tool-palette")}
          onClick={onSearch}
          title={rail ? `${t.search} (${mac ? "⌘K" : "Ctrl K"})` : undefined}
          className="mb-3 flex h-9 shrink-0 items-center gap-2 rounded-md border border-foreground/[0.09] bg-background pr-3 pl-3 text-[13.5px] text-muted-foreground transition-colors outline-none hover:border-foreground/20 hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 md:rail:mx-auto md:rail:w-9 md:rail:justify-center md:rail:px-0"
        >
          <SearchIcon className="size-4 shrink-0" />
          <span className="flex-1 truncate text-left md:rail:sr-only">{t.search}</span>
          <kbd aria-hidden className="font-sans text-[11.5px] text-muted-foreground/80 max-md:hidden md:rail:hidden">
            {mac ? "⌘K" : "Ctrl K"}
          </kbd>
        </button>
        <nav aria-label={t.nav.tools} className="shrink-0 pb-4">
          <ul>
            <li>
              <Link viewTransition to={homePath(lang)} aria-current={atHome ? "page" : undefined} onClick={onClose} title={rail ? t.nav.home : undefined} className={row}>
                <ToolIcon glyph="house" className={rowIcon} />
                <span className="md:rail:sr-only">{t.nav.home}</span>
              </Link>
            </li>
          </ul>
          {starred.length > 0 && (
            <Section label={t.nav.favorites} personal>
              {starred.map((id) => (
                <ToolRow key={id} id={id} current={current?.id === id} onClose={onClose} />
              ))}
            </Section>
          )}
          {recentIds.length > 0 && (
            <Section label={t.nav.recent} personal>
              {recentIds.map((id) => (
                <ToolRow key={id} id={id} current={current?.id === id} onClose={onClose} />
              ))}
            </Section>
          )}
          <Section label={t.nav.tools}>
            {groups.map(({ category }) => {
              const name = t.categories[category];
              return (
                <li key={category}>
                  <Link viewTransition
                    to={categoryPath(lang, category)}
                    aria-current={currentCategory === category ? "page" : undefined}
                    onClick={onClose}
                    title={rail ? name : undefined}
                    className={cn(row, current?.category === category && "text-foreground")}
                  >
                    <ToolIcon category={category} className={cn(rowIcon, current?.category === category && "text-foreground/85")} />
                    <span className="truncate md:rail:sr-only">{name}</span>
                  </Link>
                </li>
              );
            })}
          </Section>
        </nav>
        <div className="sticky bottom-0 mt-auto grid shrink-0 gap-2.5 bg-canvas pt-3 pb-3">
          {(installing === "available" || coffeeUrl) && (
            <div className="flex flex-wrap gap-1.5 md:rail:hidden">
              {installing === "available" && (
                <button type="button" onClick={() => void install()} className={pill}>
                  <DownloadIcon aria-hidden className="size-4 text-muted-foreground" />
                  {t.install}
                </button>
              )}
              {coffeeUrl && (
                <a href={coffeeUrl} target="_blank" rel="noreferrer" className={pill}>
                  <CoffeeIcon aria-hidden className="size-4 text-muted-foreground" />
                  {t.coffee}
                  <span className="sr-only"> {t.newTab}</span>
                </a>
              )}
            </div>
          )}
          <nav aria-label={t.nav.about} className="flex flex-wrap gap-x-3.5 gap-y-1 px-2 text-[12.5px] md:rail:hidden">
            {pageLinks.map((link) => (
              <Link
                key={link.page}
                viewTransition
                to={sitePagePath(link.page, lang)}
                onClick={onClose}
                aria-current={here === link.page ? "page" : undefined}
                className={footerLink}
              >
                {link.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center justify-between gap-1 md:rail:justify-center">
            <LocaleMenu alternates={alternates} onNavigate={onClose} className="md:rail:hidden" />
            <div className="flex min-w-0 items-center gap-0.5">
              <a href={repoUrl} target="_blank" rel="noreferrer" title={t.github} className={cn(quiet, "md:rail:hidden")}>
                <GitHubMark className="size-4" />
                <span className="sr-only">
                  {t.github} {t.newTab}
                </span>
              </a>
              <button type="button" onClick={toggleColorScheme} title={t.theme.toggle} className={quiet}>
                <span className="contents dark:hidden">
                  <MoonIcon className="size-4" />
                  <span className="sr-only">{t.theme.toDark}</span>
                </span>
                <span className="hidden dark:contents">
                  <SunIcon className="size-4" />
                  <span className="sr-only">{t.theme.toLight}</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
