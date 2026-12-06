import { cn } from "cn";
import {
  AudioLinesIcon,
  BotIcon,
  CalculatorIcon,
  CheckIcon,
  ChevronRightIcon,
  CodeIcon,
  FileTextIcon,
  HouseIcon,
  IdCardIcon,
  ImageIcon,
  QrCodeIcon,
  SearchIcon,
  ShieldCheckIcon,
  TypeIcon,
  WifiOffIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Link } from "react-router";
import { Logo } from "~/components/logo";
import { ToolIcon } from "~/components/tool-icon";
import { useLang, useMessages } from "~/i18n/context";
import { categoryPath, homePath, langNames, langs, type Localized } from "~/lib/paths";
import { groups, toolById, toolHref, type ToolGroup } from "~/lib/registry";
import { useShelf } from "~/lib/shelf";
import type { Category, ToolInfo } from "~/lib/types";

const categoryIcons: Record<Category, LucideIcon> = {
  pdf: FileTextIcon,
  images: ImageIcon,
  media: AudioLinesIcon,
  text: TypeIcon,
  calculators: CalculatorIcon,
  documents: IdCardIcon,
  generators: QrCodeIcon,
  dev: CodeIcon,
};

const row =
  "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[14.5px] transition-colors hover:bg-foreground/5 aria-[current=page]:bg-card aria-[current=page]:shadow-[0_1px_2px_oklch(0_0_0/7%),0_0_0_1px_oklch(0_0_0/4%)]";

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
  const recentTools = recent
    .filter((visit) => !starredSet.has(visit.id))
    .slice(0, 3)
    .map((visit) => toolById(visit.id));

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
        className={cn(
          "flex flex-col overflow-y-auto overscroll-contain bg-side px-3 pt-3.5 [scrollbar-width:thin]",
          "md:sticky md:top-2 md:h-[calc(100dvh-1rem)] md:rounded-2xl",
          open
            ? "fixed inset-y-0 left-0 z-50 w-[min(19rem,86vw)] animate-in duration-200 slide-in-from-left-4 max-md:shadow-xl"
            : "max-md:hidden",
        )}
      >
        <div className="flex shrink-0 items-center justify-between pb-3.5 pl-1.5">
          <Link to={homePath(lang)} aria-label="frikit" onClick={onClose} className="rounded-md">
            <Logo />
          </Link>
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
          className="mb-2.5 flex h-9.5 shrink-0 items-center gap-2.5 rounded-[11px] border bg-card pr-2 pl-3 text-[14.5px] text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
        >
          <SearchIcon aria-hidden className="size-4 shrink-0" />
          <span className="flex-1 truncate text-left">{t.search}</span>
          <kbd aria-hidden className="rounded-md border px-1.5 py-0.5 font-sans text-[11.5px] leading-none">
            {mac ? "⌘K" : "Ctrl K"}
          </kbd>
        </button>
        <nav aria-label={t.nav.tools} className="shrink-0">
          <Link to={homePath(lang)} aria-current={atHome ? "page" : undefined} onClick={onClose} className={row}>
            <HouseIcon aria-hidden className="size-[18px] text-muted-foreground" />
            {t.nav.home}
          </Link>
          <p className="px-2.5 pt-4 pb-1 text-xs text-muted-foreground">{t.nav.favorites}</p>
          {starred.length === 0 ? (
            <p className="px-2.5 pb-1 text-[13px] text-pretty text-muted-foreground">{t.nav.favoritesHint}</p>
          ) : (
            <ul>
              {starred.map((id) => {
                const tool = toolById(id);
                return (
                  <li key={id}>
                    <Link to={toolHref(tool, lang)} aria-current={current?.id === id ? "page" : undefined} onClick={onClose} className={row}>
                      <ToolIcon node={tool.icon} className="size-[18px] text-muted-foreground" />
                      <span className="truncate">{messages.tools[id].name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {recentTools.length > 0 && (
            <>
              <p className="px-2.5 pt-4 pb-1 text-xs text-muted-foreground">{t.nav.recent}</p>
              <ul>
                {recentTools.map((tool) => (
                  <li key={tool.id}>
                    <Link
                      to={toolHref(tool, lang)}
                      aria-current={current?.id === tool.id ? "page" : undefined}
                      onClick={onClose}
                      className={row}
                    >
                      <ToolIcon node={tool.icon} className="size-[18px] text-muted-foreground" />
                      <span className="truncate">{messages.tools[tool.id].name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="px-2.5 pt-4 pb-1 text-xs text-muted-foreground">{t.nav.tools}</p>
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
        <div className="mt-auto shrink-0 pt-5 pb-2">
          <div className="rounded-[14px] border bg-card p-3">
            <div className="flex gap-2.5 border-b pb-2.5">
              <ShieldCheckIcon aria-hidden className="size-[18px] shrink-0 text-muted-foreground" />
              <p className="text-[13.5px] leading-snug">
                <span className="block font-medium">{t.trust.title}</span>
                <span className="text-[12.5px] text-muted-foreground">{t.trust.body}</span>
              </p>
            </div>
            <TrustRow icon={WifiOffIcon} label={t.trust.offline} />
            <TrustRow icon={BotIcon} label={t.trust.agents} />
          </div>
        </div>
        <div className="sticky bottom-0 shrink-0 border-t bg-side py-2">
          <nav aria-label={t.language} className="flex items-center gap-0.5 px-1 text-[12.5px]">
            {langs.map((other) => (
              <Link
                key={other}
                to={alternates[other]}
                hrefLang={other}
                lang={other}
                title={langNames[other]}
                aria-current={other === lang ? "true" : undefined}
                onClick={onClose}
                className="rounded-md px-2 py-1 text-muted-foreground transition-colors hover:text-foreground aria-[current=true]:font-semibold aria-[current=true]:text-foreground"
              >
                {other.toUpperCase()}
              </Link>
            ))}
          </nav>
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
    <details ref={detailsRef} open={active} className="group/category">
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
  );
}

function TrustRow({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <p className="flex items-center gap-2.5 pt-1.5 text-[13px] text-muted-foreground">
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className="flex-1 truncate">{label}</span>
      <CheckIcon aria-hidden className="size-4 shrink-0 text-success" />
    </p>
  );
}
