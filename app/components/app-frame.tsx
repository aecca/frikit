import { useShortcut } from "@ui-sdk/react/shortcuts";
import { createContext, lazy, Suspense, use, useEffect, useEffectEvent, useMemo, useState, type ReactNode } from "react";
import { Link, Outlet, useLocation, useNavigate, useParams } from "react-router";
import { MenuIcon, SearchIcon } from "~/components/icons";
import { Logo } from "~/components/logo";
import { Sidebar } from "~/components/sidebar";
import { Opening } from "~/components/tool-host";
import { MessagesProvider, useLang, useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { useEmbedMode } from "~/lib/embed";
import { awaitExtension, withoutExtension } from "~/lib/extension";
import { handOff, handOffText, receiveLaunchedFiles, takeSharedFiles } from "~/lib/handoff";
import { mainActionLabel } from "~/lib/keyboard";
import { findKeywordPage, keywordLinks } from "~/lib/keywords";
import { findLanding, landingAlternates } from "~/lib/landings";
import { cheer, watchDrags } from "~/lib/pet";
import { byLang, categoryAlternates, categoryFromPath, homePath, sitePageAt, sitePagePath, type Lang } from "~/lib/paths";
import { findTool, toolAlternates, toolById, toolHref } from "~/lib/registry";

const ToolPalette = lazy(() => import("~/components/tool-palette"));
const ShortcutsDialog = lazy(() => import("~/components/shortcuts-dialog"));

type OpenFiles = { files: File[]; setFiles: (files: File[]) => void };

const OpenFilesContext = createContext<OpenFiles>({ files: [], setFiles: () => undefined });

export function useOpenFiles() {
  return use(OpenFilesContext);
}

export function AppFrame({ lang, messages, children }: { lang: Lang; messages: Messages; children?: ReactNode }) {
  return (
    <MessagesProvider lang={lang} messages={messages}>
      <Frame>{children ?? <Outlet />}</Frame>
    </MessagesProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const lang = useLang();
  const t = useMessages().app;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const embedded = useEmbedMode();
  const { slug } = useParams();
  const landing = findLanding(lang, slug);
  const current = landing ? toolById(landing.tool) : findTool(lang, slug);
  const currentCategory = current ? undefined : categoryFromPath(lang, pathname);
  const currentKeyword = current || currentCategory ? undefined : findKeywordPage(lang, pathname)?.keyword;
  const atHome = pathname === homePath(lang);
  const sitePage = sitePageAt(lang, pathname);
  const alternates = landing
    ? landingAlternates(landing)
    : current
      ? toolAlternates(current)
      : currentCategory
        ? categoryAlternates(currentCategory)
        : currentKeyword
          ? keywordLinks(currentKeyword)
          : sitePage
            ? byLang((other) => sitePagePath(sitePage, other))
            : byLang(homePath);
  const [files, setFiles] = useState<File[]>([]);
  const [receiving, setReceiving] = useState(false);
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const [paletteWanted, setPaletteWanted] = useState(false);
  const [shortcuts, setShortcuts] = useState(false);
  const [shortcutsWanted, setShortcutsWanted] = useState(false);
  const [mainLabel, setMainLabel] = useState<string | null>(null);

  function openPalette() {
    setPaletteWanted(true);
    setPalette(true);
  }

  function togglePalette() {
    setPaletteWanted(true);
    setPalette((open) => !open);
  }

  function goToSearch() {
    const input = atHome ? document.querySelector<HTMLInputElement>("[data-search]") : null;
    if (input) input.focus();
    else openPalette();
  }

  function openShortcuts() {
    setMainLabel(mainActionLabel());
    setShortcutsWanted(true);
    setShortcuts(true);
  }

  useShortcut(embedded ? null : "mod+k", togglePalette);
  useShortcut(embedded ? null : "/", goToSearch);
  useShortcut(embedded ? null : "?", openShortcuts);

  function openFiles(opened: File[]) {
    cheer();
    setFiles(opened);
    navigate(homePath(lang), { viewTransition: true });
  }

  useEffect(() => watchDrags(), []);

  useEffect(() => {
    receiveLaunchedFiles(setFiles);
    if (!new URLSearchParams(window.location.search).has("shared")) return;
    navigate(homePath(lang), { replace: true });
    void takeSharedFiles().then((shared) => {
      if (shared.length > 0) setFiles(shared);
    });
  }, [lang, navigate]);

  useEffect(
    () =>
      awaitExtension({
        waiting: () => setReceiving(true),
        absent: () => navigate(withoutExtension(window.location.href), { replace: true }),
        arrived: (arrival) => {
          setReceiving(false);
          if ("problem" in arrival) {
            navigate(homePath(lang), { replace: true, state: { extension: arrival.problem } });
          } else if ("text" in arrival) {
            handOffText(arrival.text);
            navigate(toolHref(arrival.tool, lang), { replace: true });
          } else if (arrival.tool) {
            handOff(arrival.files);
            navigate(toolHref(arrival.tool, lang), { replace: true });
          } else {
            cheer();
            setFiles(arrival.files);
            navigate(homePath(lang), { replace: true });
          }
        },
      }),
    [lang, navigate],
  );

  const openFilesValue = useMemo(() => ({ files, setFiles }), [files]);

  if (embedded) {
    return (
      <OpenFilesContext value={openFilesValue}>
        <div className="@container/main flex min-h-dvh flex-col bg-background">
          <main className="flex flex-1 flex-col">{children}</main>
          <footer className="flex items-center justify-between gap-3 border-t px-4 py-2 text-xs text-muted-foreground">
            <a
              href={`https://frikit.app${pathname}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-foreground/80 transition-colors hover:text-foreground"
            >
              <span className="inline-flex origin-left scale-75">
                <Logo />
              </span>
              <span>{t.frame.poweredBy}</span>
            </a>
            {current?.internet !== "always" && <span>{t.frame.local}</span>}
          </footer>
        </div>
      </OpenFilesContext>
    );
  }

  return (
    <OpenFilesContext value={openFilesValue}>
      <div className="min-h-dvh md:grid md:grid-cols-[15rem_minmax(0,1fr)] md:bg-canvas md:transition-[grid-template-columns] md:duration-300 md:ease-[cubic-bezier(0.2,0.7,0.2,1)] md:rail:grid-cols-[3.75rem_minmax(0,1fr)] motion-reduce:transition-none">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b bg-background pr-2 pl-4 md:hidden">
          <Link viewTransition to={homePath(lang)} aria-label="frikit" className="mr-auto rounded-md">
            <Logo />
          </Link>
          <button type="button" aria-label={t.search} aria-haspopup="dialog" onClick={openPalette} className="grid size-10 place-items-center rounded-lg text-muted-foreground">
            <SearchIcon className="size-5" />
          </button>
          <button type="button" aria-label={t.nav.menu} aria-expanded={menu} onClick={() => setMenu(true)} className="grid size-10 place-items-center rounded-lg text-muted-foreground">
            <MenuIcon className="size-5" />
          </button>
        </header>
        <Sidebar
          current={current}
          currentCategory={currentCategory}
          atHome={atHome}
          alternates={alternates}
          open={menu}
          onClose={() => setMenu(false)}
          onSearch={openPalette}
          onShortcuts={openShortcuts}
        />
        <div className="min-w-0 md:py-2 md:pr-2">
          <div className="@container/main flex min-h-[calc(100dvh-3.5rem)] min-w-0 flex-col overflow-clip bg-background [view-transition-name:page] md:min-h-[calc(100dvh-1rem)] md:rounded-xl md:border md:border-foreground/[0.07] md:shadow-[0_1px_2px_oklch(0_0_0/4%)] dark:md:border-foreground/[0.06]">
            <main className="flex flex-1 flex-col">{receiving ? <Opening /> : children}</main>
          </div>
        </div>
      </div>
      {!atHome && <DropGuard onDrop={openFiles} />}
      {paletteWanted && (
        <Suspense>
          <ToolPalette open={palette} onOpenChange={setPalette} />
        </Suspense>
      )}
      {shortcutsWanted && (
        <Suspense>
          <ShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} tool={current?.id} main={mainLabel} />
        </Suspense>
      )}
    </OpenFilesContext>
  );
}

function DropGuard({ onDrop }: { onDrop: (files: File[]) => void }) {
  const t = useMessages().app;
  const [dragging, setDragging] = useState(false);
  const deliver = useEffectEvent(onDrop);

  useEffect(() => {
    let fromPage = false;
    let leaving: ReturnType<typeof setTimeout> | undefined;
    const carriesFiles = (event: DragEvent) => !fromPage && (event.dataTransfer?.types.includes("Files") ?? false);
    const onDragStart = () => {
      fromPage = true;
    };
    const onDragEnd = () => {
      fromPage = false;
    };
    const onDragOver = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      clearTimeout(leaving);
      leaving = setTimeout(() => setDragging(false), 150);
      if (event.defaultPrevented) {
        setDragging(false);
        return;
      }
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
      setDragging(true);
    };
    const onDropEvent = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      clearTimeout(leaving);
      setDragging(false);
      if (event.defaultPrevented) return;
      event.preventDefault();
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length > 0) deliver(files);
    };
    window.addEventListener("dragstart", onDragStart);
    window.addEventListener("dragend", onDragEnd);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("drop", onDropEvent);
    return () => {
      clearTimeout(leaving);
      window.removeEventListener("dragstart", onDragStart);
      window.removeEventListener("dragend", onDragEnd);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("drop", onDropEvent);
    };
  }, []);

  if (!dragging) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-3 z-50 grid animate-in place-items-center rounded-2xl border-2 border-dashed border-foreground/20 bg-background/90 px-6 text-center text-lg font-medium duration-200 fade-in-0"
    >
      {t.dropToSee}
    </div>
  );
}
