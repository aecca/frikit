import { cn } from "cn";
import {
  AudioLinesIcon,
  CalculatorIcon,
  ChevronRightIcon,
  CodeIcon,
  FileTextIcon,
  FolderArchiveIcon,
  HouseIcon,
  IdCardIcon,
  ImageIcon,
  MoonIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  QrCodeIcon,
  SearchIcon,
  SunIcon,
  TypeIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { Flag } from "~/components/flag";
import { GitHubMark } from "~/components/github-mark";
import { Logo } from "~/components/logo";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { categoryPath, creditsPath, homePath, langNames, langs, type Localized } from "~/lib/paths";
import { repoUrl } from "~/lib/project";
import { groups, toolById, toolHref, type ToolGroup } from "~/lib/registry";
import { useShelf } from "~/lib/shelf";
import { toggleColorScheme } from "~/lib/theme";
import type { Category, ToolInfo } from "~/lib/types";

const categoryIcons: Record<Category, LucideIcon> = {
  pdf: FileTextIcon,
  images: ImageIcon,
  media: AudioLinesIcon,
  text: TypeIcon,
  data: FolderArchiveIcon,
  calculators: CalculatorIcon,
  documents: IdCardIcon,
  generators: QrCodeIcon,
  dev: CodeIcon,
};

const row =
  "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[14.5px] transition-colors hover:bg-foreground/5 aria-[current=page]:bg-card aria-[current=page]:shadow-[0_1px_2px_oklch(0_0_0/7%),0_0_0_1px_oklch(0_0_0/4%)] md:rail:justify-center md:rail:px-0";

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
    if (rail) localStorage.setItem(railKey, "rail");
    else localStorage.removeItem(railKey);
  } catch {
    return;
  }
}

function RailToggle() {
  const t = useMessages().app.nav;
  const rail = useRail();
  const Icon = rail ? PanelLeftOpenIcon : PanelLeftCloseIcon;
  const label = rail ? t.expand : t.collapse;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-expanded={!rail}
      aria-controls="sidebar"
      onClick={() => setRail(!rail)}
      className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground max-md:hidden"
    >
      <Icon className="size-[18px]" />
    </button>
  );
}

const noSubscription = () => () => {};

function useMac() {
  return useSyncExternalStore(noSubscription, () => /Mac|iPhone|iPad/.test(navigator.userAgent), () => true);
}

export function Sidebar({
  current,
  currentCategory,
  atHome,
  alternates,
  open,
  onClose,
  onSearch,
}: {
  current?: ToolInfo;
  currentCategory?: Category;
  atHome: boolean;
  alternates: Localized<string>;
  open: boolean;
  onClose: () => void;
  onSearch: () => void;
}) {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.app;
  const mac = useMac();
  const { starred, recent } = useShelf();
  const activeCategory = current?.category ?? currentCategory;
  const starredSet = new Set(starred);
  const recentTools = recent.filter((visit) => !starredSet.has(visit.id)).slice(0, 4);

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label={t.nav.closeMenu}
          onClick={onClose}
          className="fixed inset-0 z-40 animate-in bg-black/25 duration-150 fade-in-0 md:hidden"
        />
      )}
      <aside
        id="sidebar"
        className={cn(
          "flex flex-col overflow-x-hidden overflow-y-auto overscroll-contain bg-side px-3 pt-3.5 [scrollbar-width:thin]",
          "md:sticky md:top-2 md:h-[calc(100dvh-1rem)] md:rounded-2xl md:rail:px-2",
          open
            ? "fixed inset-y-0 left-0 z-50 w-[min(19rem,86vw)] animate-in duration-200 slide-in-from-left-4 max-md:shadow-xl"
            : "max-md:hidden",
        )}
      >
        <div className="flex shrink-0 items-center justify-between pb-3.5 pl-1.5 md:rail:flex-col md:rail:gap-3 md:rail:pl-0">
          <Link to={homePath(lang)} aria-label="frikit" onClick={onClose} className="rounded-md">
            <Logo />
          </Link>
          <RailToggle />
          <button
            type="button"
            aria-label={t.nav.closeMenu}
            onClick={onClose}
            className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-foreground/5 md:hidden"
          >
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
          title={t.search}
          className="mb-2.5 flex h-9.5 shrink-0 items-center gap-2.5 rounded-[11px] border bg-card pr-2 pl-3 text-[14.5px] text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 md:rail:justify-center md:rail:px-0"
        >
          <SearchIcon aria-hidden className="size-4 shrink-0" />
          <span className="flex-1 truncate text-left md:rail:sr-only">{t.search}</span>
          <kbd aria-hidden className="rounded-md border px-1.5 py-0.5 font-sans text-[11.5px] leading-none md:rail:hidden">
            {mac ? "⌘K" : "Ctrl K"}
          </kbd>
        </button>
        <nav aria-label={t.nav.tools} className="shrink-0">
          <Link to={homePath(lang)} aria-current={atHome ? "page" : undefined} onClick={onClose} title={t.nav.home} className={row}>
            <HouseIcon aria-hidden className="size-[18px] text-muted-foreground" />
            <span className="md:rail:sr-only">{t.nav.home}</span>
          </Link>
          {starred.length > 0 && (
            <>
              <p className="px-2.5 pt-4 pb-1 text-xs text-muted-foreground md:rail:sr-only">{t.nav.favorites}</p>
              <ul>
              {starred.map((id) => {
                const tool = toolById(id);
                return (
                  <li key={id}>
                    <Link
                      to={toolHref(tool, lang)}
                      aria-current={current?.id === id ? "page" : undefined}
                      onClick={onClose}
                      title={messages.tools[id].name}
                      className={row}
                    >
                      <ToolIcon node={tool.icon} className="size-[18px] shrink-0 text-muted-foreground" />
                      <span className="truncate md:rail:sr-only">{messages.tools[id].name}</span>
                    </Link>
                  </li>
                );
              })}
              </ul>
            </>
          )}
          {recentTools.length > 0 && (
            <>
              <p className="px-2.5 pt-4 pb-1 text-xs text-muted-foreground md:rail:sr-only">{t.nav.recent}</p>
              <ul>
                {recentTools.map(({ id }) => {
                  const tool = toolById(id);
                  return (
                    <li key={id}>
                      <Link
                        to={toolHref(tool, lang)}
                        aria-current={current?.id === id ? "page" : undefined}
                        onClick={onClose}
                        title={messages.tools[id].name}
                        className={row}
                      >
                        <ToolIcon node={tool.icon} className="size-[18px] shrink-0 text-muted-foreground" />
                        <span className="truncate md:rail:sr-only">{messages.tools[id].name}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          <p className="px-2.5 pt-4 pb-1 text-xs text-muted-foreground md:rail:sr-only">{t.nav.tools}</p>
          {groups.map((group) => (
            <SidebarCategory
              key={group.category}
              group={group}
              active={activeCategory === group.category}
              isCategoryPage={currentCategory === group.category}
              currentToolId={current?.id}
              onClose={onClose}
            />
          ))}
        </nav>
        <div className="sticky bottom-0 mt-auto flex shrink-0 items-center justify-between gap-1.5 border-t bg-side py-2.5 md:rail:justify-center md:rail:border-t-0">
          <nav aria-label={t.language} className="flex items-center gap-0.5 md:rail:hidden">
            {langs.map((other) => (
              <Link
                key={other}
                to={alternates[other]}
                hrefLang={other}
                lang={other}
                title={langNames[other]}
                aria-current={other === lang ? "true" : undefined}
                onClick={onClose}
                className="grid size-8 place-items-center rounded-md transition-colors hover:bg-foreground/5 aria-[current=true]:bg-card aria-[current=true]:shadow-[0_1px_2px_oklch(0_0_0/7%),0_0_0_1px_oklch(0_0_0/4%)]"
              >
                <Flag lang={other} />
                <span className="sr-only">{langNames[other]}</span>
              </Link>
            ))}
          </nav>
          <div className="flex min-w-0 items-center gap-0.5">
            <Link
              to={creditsPath(lang)}
              onClick={onClose}
              className="truncate rounded-md px-2 py-1 text-[12.5px] text-muted-foreground transition-colors hover:text-foreground md:rail:hidden"
            >
              {t.creditsShort}
            </Link>
            <a
              href={repoUrl}
              target="_blank"
              rel="noreferrer"
              title={t.github}
              className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground md:rail:hidden"
            >
              <GitHubMark className="size-4" />
              <span className="sr-only">
                {t.github} {t.newTab}
              </span>
            </a>
            <button
              type="button"
              onClick={toggleColorScheme}
              title={t.theme.toggle}
              className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              <span className="contents dark:hidden">
                <MoonIcon aria-hidden className="size-4" />
                <span className="sr-only">{t.theme.toDark}</span>
              </span>
              <span className="hidden dark:contents">
                <SunIcon aria-hidden className="size-4" />
                <span className="sr-only">{t.theme.toLight}</span>
              </span>
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

const sidebarPreviewLimit = 5;

function SidebarCategory({
  group,
  active,
  isCategoryPage,
  currentToolId,
  onClose,
}: {
  group: ToolGroup;
  active: boolean;
  isCategoryPage: boolean;
  currentToolId?: ToolInfo["id"];
  onClose: () => void;
}) {
  const lang = useLang();
  const messages = useMessages();
  const t = messages.app;
  const Icon = categoryIcons[group.category];
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (active && detailsRef.current) detailsRef.current.open = true;
  }, [active]);

  const preview = group.tools.slice(0, sidebarPreviewLimit);
  const currentInGroup = currentToolId ? group.tools.find((tool) => tool.id === currentToolId) : undefined;
  const shown =
    currentInGroup && !preview.some((tool) => tool.id === currentInGroup.id)
      ? [...preview.slice(0, sidebarPreviewLimit - 1), currentInGroup]
      : preview;
  const hasMore = group.tools.length > shown.length;

  return (
    <>
    <Link
      to={categoryPath(lang, group.category)}
      aria-current={isCategoryPage ? "page" : undefined}
      title={t.categories[group.category]}
      className={cn(row, "hidden md:rail:flex", active && "bg-card shadow-[0_1px_2px_oklch(0_0_0/7%),0_0_0_1px_oklch(0_0_0/4%)]")}
    >
      <Icon aria-hidden className="size-[18px] text-muted-foreground" />
      <span className="sr-only">{t.categories[group.category]}</span>
    </Link>
    <details ref={detailsRef} open={active} className="group/category md:rail:hidden">
      <summary
        className={cn(
          row,
          "cursor-pointer list-none select-none group-open/category:font-medium [&::-webkit-details-marker]:hidden",
          isCategoryPage && "bg-card font-medium shadow-[0_1px_2px_oklch(0_0_0/7%),0_0_0_1px_oklch(0_0_0/4%)]",
        )}
      >
        <Icon aria-hidden className="size-[18px] text-muted-foreground" />
        <span className="flex-1">{t.categories[group.category]}</span>
        <span className="text-[12.5px] text-muted-foreground tabular-nums group-open/category:hidden">{group.tools.length}</span>
        <ChevronRightIcon aria-hidden className="hidden size-4 rotate-90 text-muted-foreground group-open/category:block" />
      </summary>
      <ul className="mt-0.5 mb-1.5 ml-[1.15rem] border-l pl-3">
        {shown.map((tool) => (
          <li key={tool.id}>
            <Link
              to={toolHref(tool, lang)}
              aria-current={currentToolId === tool.id ? "page" : undefined}
              onClick={onClose}
              className="block truncate rounded-md px-2 py-1.5 text-[13.5px] text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:bg-card aria-[current=page]:font-medium aria-[current=page]:text-foreground aria-[current=page]:shadow-[0_1px_2px_oklch(0_0_0/7%)]"
            >
              {messages.tools[tool.id].name}
            </Link>
          </li>
        ))}
        {hasMore && (
          <li>
            <Link
              to={categoryPath(lang, group.category)}
              aria-current={isCategoryPage ? "page" : undefined}
              onClick={onClose}
              className="block truncate rounded-md px-2 py-1.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {messages.home.showAll(group.tools.length)} →
            </Link>
          </li>
        )}
      </ul>
    </details>
    </>
  );
}
