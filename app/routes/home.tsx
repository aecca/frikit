import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router";
import { Launcher } from "~/components/launcher";
import { Shell } from "~/components/shell";
import { ToolList } from "~/components/tool-list";
import { catalog, type CatalogGroup } from "~/lib/catalog.server";
import { type FileKind, isKind, kindsOf } from "~/lib/file-kinds";
import { handOff, receiveLaunchedFiles, takeAllFiles, takeSharedFiles } from "~/lib/handoff";
import { ui } from "~/lib/i18n";
import { byLang, homePath, langFromRequest, type Lang } from "~/lib/paths";
import { matchesAll, queryWords } from "~/lib/search";
import { pageMeta } from "~/lib/seo";
import type { Category, SearchableTool } from "~/lib/types";
import type { Route } from "./+types/home";

const texts = {
  es: {
    forKind: {
      pdf: ["Para este PDF", "Para estos PDF"],
      image: ["Para esta imagen", "Para estas imágenes"],
      video: ["Para este video", "Para estos videos"],
      audio: ["Para este audio", "Para estos audios"],
      xml: ["Para este XML", "Para estos XML"],
    },
    unknown: "Todavía no tenemos herramientas para este tipo de archivo.",
    allTools: "Ver todas las herramientas",
  },
  pt: {
    forKind: {
      pdf: ["Para este PDF", "Para estes PDFs"],
      image: ["Para esta imagem", "Para estas imagens"],
      video: ["Para este vídeo", "Para estes vídeos"],
      audio: ["Para este áudio", "Para estes áudios"],
      xml: ["Para este XML", "Para estes XMLs"],
    },
    unknown: "Ainda não temos ferramentas para este tipo de arquivo.",
    allTools: "Ver todas as ferramentas",
  },
  en: {
    forKind: {
      pdf: ["For this PDF", "For these PDFs"],
      image: ["For this image", "For these images"],
      video: ["For this video", "For these videos"],
      audio: ["For this audio file", "For these audio files"],
      xml: ["For this XML file", "For these XML files"],
    },
    unknown: "We don't have tools for this kind of file yet.",
    allTools: "See all tools",
  },
} satisfies Record<Lang, { forKind: Record<FileKind, [string, string]>; unknown: string; allTools: string }>;

export function loader({ request }: Route.LoaderArgs) {
  const lang = langFromRequest(request);
  return { lang, groups: catalog(lang) };
}

export function meta({ loaderData }: Route.MetaArgs) {
  const t = ui[loaderData.lang];
  return pageMeta({
    lang: loaderData.lang,
    title: `frikit: ${t.homeTitle.toLowerCase()}`,
    description: t.homeDescription,
    alternates: byLang(homePath),
  });
}

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable=true]") !== null;
}

function prefersReducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function Home({ loaderData }: Route.ComponentProps) {
  const { lang, groups } = loaderData;
  const t = ui[lang];
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const words = queryWords(query);
  const matches = groups
    .map((group) => ({ ...group, tools: group.tools.filter((tool) => matchesAll(tool.search, words)) }))
    .filter((group) => group.tools.length > 0);
  const first = words.length > 0 ? matches[0]?.tools[0] : undefined;

  useLayoutEffect(() => {
    const handed = takeAllFiles();
    if (handed.length > 0) setFiles(handed);
  }, []);

  useEffect(() => {
    receiveLaunchedFiles(setFiles);
    if (!new URLSearchParams(window.location.search).has("shared")) return;
    navigate(homePath(lang), { replace: true });
    takeSharedFiles().then((shared) => {
      if (shared.length > 0) setFiles(shared);
    });
  }, [lang, navigate]);

  useEffect(() => {
    function focusSearch(event: globalThis.KeyboardEvent) {
      const shortcut = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      const slash = event.key === "/" && !event.metaKey && !event.ctrlKey && !isTyping(event.target);
      if (!shortcut && !slash) return;
      if (!search.current) return;
      event.preventDefault();
      search.current.focus();
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);

  function toolLinks() {
    return [...(list.current?.querySelectorAll<HTMLAnchorElement>("a[data-tool]") ?? [])];
  }

  function onInputKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" && first) {
      event.preventDefault();
      navigate(first.href);
    } else if (event.key === "ArrowDown" && words.length > 0) {
      event.preventDefault();
      toolLinks()[0]?.focus();
    }
  }

  function onToolKeyDown(event: KeyboardEvent<HTMLAnchorElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const links = toolLinks();
    const next = links.indexOf(event.currentTarget) + (event.key === "ArrowDown" ? 1 : -1);
    if (next >= 0) links[next]?.focus();
    else search.current?.focus();
  }

  function clearFiles() {
    setFiles([]);
    requestAnimationFrame(() => search.current?.focus());
  }

  return (
    <Shell lang={lang} search={false} dropGuard={false}>
      <h1 className="max-w-2xl text-[2rem] leading-[1.1] font-semibold tracking-[-0.025em] text-balance sm:text-[2.75rem]">
        {t.homeTitle}
      </h1>
      <p className="mt-3 text-pretty text-muted-foreground sm:text-lg">{t.homeSubtitle}</p>
      <Launcher
        lang={lang}
        query={query}
        onQuery={setQuery}
        files={files}
        onFiles={(chosen) => (chosen.length > 0 ? setFiles(chosen) : clearFiles())}
        inputRef={search}
        onInputKeyDown={onInputKeyDown}
      />
      <div ref={list}>
        {files.length > 0 ? (
          <FileTools
            lang={lang}
            files={files}
            tools={groups.flatMap((group) => group.tools)}
            onToolKeyDown={onToolKeyDown}
            onClear={clearFiles}
          />
        ) : words.length > 0 ? (
          matches.length === 0 ? (
            <p className="mt-14 text-muted-foreground">{t.noResults}</p>
          ) : (
            matches.map((group) => (
              <section key={group.category} className="mt-12">
                <h2 className="mb-2 text-lg font-semibold tracking-tight">{t.categories[group.category]}</h2>
                <ToolList tools={group.tools} highlight={first?.id} onKeyDown={onToolKeyDown} />
              </section>
            ))
          )
        ) : (
          <Catalog lang={lang} groups={groups} />
        )}
      </div>
    </Shell>
  );
}

function FileTools({
  lang,
  files,
  tools,
  onToolKeyDown,
  onClear,
}: {
  lang: Lang;
  files: File[];
  tools: SearchableTool[];
  onToolKeyDown: (event: KeyboardEvent<HTMLAnchorElement>) => void;
  onClear: () => void;
}) {
  const own = texts[lang];
  const shown = new Set<string>();
  const sections = kindsOf(files)
    .map((kind) => {
      const matching = tools.filter((tool) => tool.inputs.includes(kind) && !shown.has(tool.id));
      for (const tool of matching) shown.add(tool.id);
      const count = files.filter((file) => isKind(file, kind)).length;
      return { kind, title: own.forKind[kind][count === 1 ? 0 : 1], tools: matching };
    })
    .filter((section) => section.tools.length > 0);

  if (sections.length === 0) {
    return (
      <div className="mt-12 grid animate-in justify-items-start gap-3 duration-300 fade-in-0 slide-in-from-bottom-2">
        <p className="text-muted-foreground">{own.unknown}</p>
        <button
          type="button"
          onClick={onClear}
          className="underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
        >
          {own.allTools}
        </button>
      </div>
    );
  }

  return sections.map((section) => (
    <section key={section.kind} className="mt-12 animate-in duration-300 fade-in-0 slide-in-from-bottom-2">
      <h2 className="mb-2 text-lg font-semibold tracking-tight">{section.title}</h2>
      <ToolList tools={section.tools} onOpen={() => handOff(files)} onKeyDown={onToolKeyDown} />
    </section>
  ));
}

function Catalog({ lang, groups }: { lang: Lang; groups: CatalogGroup[] }) {
  const t = ui[lang];
  const [current, setCurrent] = useState<Category | undefined>(groups[0]?.category);
  const [stuck, setStuck] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const visible = new Map<string, boolean>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) visible.set(entry.target.id, entry.isIntersecting);
        const top = groups.find((group) => visible.get(group.category));
        if (top) setCurrent(top.category);
      },
      { rootMargin: "-56px 0px -60% 0px" },
    );
    for (const group of groups) {
      const section = document.getElementById(group.category);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [groups]);

  useEffect(() => {
    if (!sentinel.current) return;
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting));
    observer.observe(sentinel.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const box = strip.current;
    const link = box?.querySelector<HTMLElement>(`[data-category="${current}"]`);
    if (!box || !link) return;
    const start = link.offsetLeft - box.offsetLeft;
    if (start < box.scrollLeft || start + link.offsetWidth > box.scrollLeft + box.clientWidth) {
      box.scrollTo({ left: start - 16, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    }
  }, [current]);

  function jump(category: Category) {
    const section = document.getElementById(category);
    if (!section) return;
    section.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
    history.replaceState(history.state, "", `#${category}`);
    setCurrent(category);
  }

  return (
    <>
      <div ref={sentinel} aria-hidden className="mt-10 h-px" />
      <nav
        aria-label={t.sections}
        data-stuck={stuck || undefined}
        className="sticky top-0 z-20 -mx-5 border-b border-transparent bg-background px-5 transition-colors duration-200 data-stuck:border-border sm:-mx-8 sm:px-8"
      >
        <div ref={strip} className="flex gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {groups.map((group) => (
            <a
              key={group.category}
              href={`#${group.category}`}
              data-category={group.category}
              aria-current={current === group.category ? "true" : undefined}
              onClick={(event) => {
                event.preventDefault();
                jump(group.category);
              }}
              className="relative shrink-0 py-3 text-sm whitespace-nowrap text-muted-foreground transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-foreground after:opacity-0 after:transition-opacity hover:text-foreground aria-[current=true]:text-foreground aria-[current=true]:after:opacity-100"
            >
              {t.categories[group.category]}
            </a>
          ))}
        </div>
      </nav>
      {groups.map((group) => (
        <section key={group.category} id={group.category} className="mt-12 scroll-mt-16 first-of-type:mt-6">
          <h2 className="mb-2 text-lg font-semibold tracking-tight">{t.categories[group.category]}</h2>
          <ToolList tools={group.tools} />
        </section>
      ))}
    </>
  );
}
