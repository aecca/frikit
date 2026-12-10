import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@ui-sdk/react/menu";
import { cn } from "cn";
import { useSyncExternalStore, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import {
  ArrowUpRightIcon,
  DownloadIcon,
  KeyboardIcon,
  MoonIcon,
  PanelLeftIcon,
  SearchIcon,
  SettingsIcon,
  SunIcon,
  XIcon,
} from "~/components/icons";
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

const menuItem =
  "flex cursor-default items-center gap-2.5 rounded-md px-2 py-1.5 text-[14px] outline-hidden select-none data-highlighted:bg-accent aria-[current=page]:font-medium";

const personalRows = 5;
const recentRows = 3;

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
      <p className="px-2 pt-6 pb-1.5 text-[12px] text-muted-foreground md:rail:hidden">{label}</p>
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
    .slice(0, Math.min(recentRows, Math.max(0, personalRows - starred.length)))
    .map((visit) => visit.id);
  const railLabel = rail ? t.nav.expand : t.nav.collapse;
  const installing = useInstall();
  const here = sitePageAt(lang, useLocation().pathname);
  const pageLinks = [
    { page: "settings", label: t.settings },
    { page: "privacy", label: t.privacyShort },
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
          <kbd aria-hidden className="font-sans text-[11.5px] text-muted-foreground max-md:hidden md:rail:hidden">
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
        <div className="sticky bottom-0 mt-auto grid shrink-0 gap-2 bg-canvas pt-3 pb-3">
          {installing === "available" && (
            <button
              type="button"
              onClick={() => void install()}
              className="flex items-center gap-3 rounded-lg bg-card p-2.5 text-left shadow-raise ring-1 ring-foreground/[0.06] transition-shadow outline-none hover:ring-foreground/15 focus-visible:ring-3 focus-visible:ring-ring/20 md:rail:hidden"
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-foreground text-background">
                <DownloadIcon aria-hidden className="size-[18px]" />
              </span>
              <span className="grid min-w-0">
                <span className="truncate text-[13.5px] font-medium">{t.installApp}</span>
                <span className="truncate text-[12px] text-muted-foreground">{t.installHint}</span>
              </span>
            </button>
          )}
          <div className="flex items-center justify-between gap-1 md:rail:flex-col md:rail:justify-center">
            <LocaleMenu alternates={alternates} onNavigate={onClose} className="md:rail:hidden" />
            <div className="flex items-center gap-0.5 md:rail:flex-col">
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
              <Menu>
                <MenuTrigger aria-label={t.nav.more} title={t.nav.more} className={cn(quiet, "aria-expanded:bg-foreground/5 aria-expanded:text-foreground")}>
                  <SettingsIcon className="size-4" />
                </MenuTrigger>
                <MenuContent
                  side="top"
                  align="end"
                  sideOffset={6}
                  className="z-50 min-w-48 origin-(--transform-origin) rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 animation-duration-100 data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0"
                >
                  {pageLinks.map((link) => (
                    <MenuItem
                      key={link.page}
                      render={<Link viewTransition to={sitePagePath(link.page, lang)} onClick={onClose} aria-current={here === link.page ? "page" : undefined} />}
                      className={menuItem}
                    >
                      {link.label}
                    </MenuItem>
                  ))}
                  <MenuSeparator className="-mx-1 my-1 h-px bg-foreground/10" />
                  <MenuItem render={<a href={repoUrl} target="_blank" rel="noreferrer" />} className={menuItem}>
                    {t.github}
                    <span className="sr-only"> {t.newTab}</span>
                    <ArrowUpRightIcon aria-hidden className="ml-auto size-3.5 text-muted-foreground" />
                  </MenuItem>
                  {coffeeUrl && (
                    <MenuItem render={<a href={coffeeUrl} target="_blank" rel="noreferrer" />} className={menuItem}>
                      {t.coffee}
                      <span className="sr-only"> {t.newTab}</span>
                      <ArrowUpRightIcon aria-hidden className="ml-auto size-3.5 text-muted-foreground" />
                    </MenuItem>
                  )}
                </MenuContent>
              </Menu>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
