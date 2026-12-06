import { SearchIcon } from "lucide-react";
import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { Logo } from "~/components/logo";
import { handOff } from "~/lib/handoff";
import { langNames, ui } from "~/lib/i18n";
import { byLang, creditsPath, homePath, langs, type Lang, type Localized } from "~/lib/paths";

const ToolPalette = lazy(() => import("~/components/tool-palette"));

export function Shell({
  lang,
  alternates,
  search = true,
  dropGuard = true,
  children,
}: {
  lang: Lang;
  alternates?: Localized<string>;
  search?: boolean;
  dropGuard?: boolean;
  children: ReactNode;
}) {
  const t = ui[lang];
  const targets = alternates ?? byLang(homePath);
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-5 sm:px-8">
      <header className="flex h-16 items-center gap-3">
        <Link to={homePath(lang)} aria-label="frikit" className="-m-1 mr-auto rounded-md p-1">
          <Logo />
        </Link>
        {search && <PaletteButton lang={lang} />}
        <nav aria-label={t.language} className="-mr-2 flex items-center text-[13px]">
          {langs.map((other) => (
            <Link
              key={other}
              to={targets[other]}
              hrefLang={other}
              lang={other}
              title={langNames[other]}
              aria-current={other === lang ? "true" : undefined}
              className="rounded-md px-2 py-1.5 text-muted-foreground transition-colors hover:text-foreground aria-[current=true]:font-medium aria-[current=true]:text-foreground"
            >
              {other.toUpperCase()}
            </Link>
          ))}
        </nav>
      </header>
      <main className="flex-1 pt-8 pb-24 sm:pt-14">{children}</main>
      <footer className="flex flex-wrap gap-x-5 gap-y-1 py-8 text-[13px] text-muted-foreground">
        <span>{t.footer}</span>
        <Link to={creditsPath(lang)} className="transition-colors hover:text-foreground">
          {t.credits}
        </Link>
      </footer>
      {dropGuard && <DropGuard lang={lang} />}
    </div>
  );
}

function PaletteButton({ lang }: { lang: Lang }) {
  const t = ui[lang];
  const [open, setOpen] = useState(false);
  const [wanted, setWanted] = useState(false);
  const [mac, setMac] = useState(true);

  useEffect(() => {
    setMac(/Mac|iPhone|iPad/.test(navigator.userAgent));
    function toggle(event: KeyboardEvent) {
      if (event.key.toLowerCase() !== "k" || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      setWanted(true);
      setOpen((isOpen) => !isOpen);
    }
    window.addEventListener("keydown", toggle);
    return () => window.removeEventListener("keydown", toggle);
  }, []);

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+K Control+K"
        onPointerEnter={() => void import("~/components/tool-palette")}
        onFocus={() => void import("~/components/tool-palette")}
        onClick={() => {
          setWanted(true);
          setOpen(true);
        }}
        className="flex h-9 items-center gap-2 rounded-lg border bg-card px-3 text-sm text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 max-sm:w-9 max-sm:justify-center max-sm:px-0 sm:w-60"
      >
        <SearchIcon aria-hidden className="size-4 shrink-0" />
        <span className="max-sm:sr-only">{t.search}</span>
        <kbd aria-hidden className="ml-auto font-sans text-xs tracking-wide max-sm:hidden">
          {mac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>
      {wanted && (
        <Suspense>
          <ToolPalette lang={lang} open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </>
  );
}

function DropGuard({ lang }: { lang: Lang }) {
  const t = ui[lang];
  const navigate = useNavigate();
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    let depth = 0;
    let fromPage = false;
    const carriesFiles = (event: DragEvent) => !fromPage && (event.dataTransfer?.types.includes("Files") ?? false);
    const start = () => {
      fromPage = true;
    };
    const end = () => {
      fromPage = false;
    };
    const enter = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      depth += 1;
      setDragging(true);
    };
    const leave = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const over = (event: DragEvent) => {
      if (!carriesFiles(event) || event.defaultPrevented) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    };
    const drop = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      depth = 0;
      setDragging(false);
      if (event.defaultPrevented) return;
      event.preventDefault();
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length === 0) return;
      handOff(files);
      navigate(homePath(lang));
    };
    const events = { dragstart: start, dragend: end, dragenter: enter, dragleave: leave, dragover: over, drop } as const;
    for (const [name, listener] of Object.entries(events)) window.addEventListener(name, listener as EventListener);
    return () => {
      for (const [name, listener] of Object.entries(events)) window.removeEventListener(name, listener as EventListener);
    };
  }, [lang, navigate]);

  if (!dragging) return null;
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-3 z-50 grid animate-in place-items-center rounded-xl border-2 border-dashed border-foreground/20 bg-background/90 px-6 text-center text-lg font-medium duration-200 fade-in-0"
    >
      {t.dropToSee}
    </div>
  );
}
