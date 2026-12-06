import { cn } from "cn";
import { ArrowLeftIcon, ArrowRightIcon, DownloadIcon, RotateCwIcon, Trash2Icon, Undo2Icon } from "lucide-react";
import {
  memo,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useReducer,
  useRef,
  useState,
} from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import {
  PageButton,
  PageCell,
  PageGrid,
  PageThumbnail,
  PdfHeader,
  type PdfPages,
  usePdfPages,
} from "~/components/pdf-pages";
import { Button } from "~/components/ui/button";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { pdfProblems } from "~/lib/pdf-problems";
import { changePlan, isOriginal, organizePdf, type PageAction, type PagePlan, type PlanNotice, startPlan } from "./logic";

const texts = {
  es: {
    pages: (count: number) => (count === 1 ? "1 página" : `${count} páginas`),
    deleted: (count: number) => (count === 1 ? "1 borrada" : `${count} borradas`),
    reading: "Leyendo…",
    list: "Páginas",
    page: (number: number) => `página ${number}`,
    left: "Mover a la izquierda",
    right: "Mover a la derecha",
    rotate: "Girar",
    remove: "Borrar",
    reset: "Volver al original",
    download: "Descargar PDF",
    dragHint: "Arrastra las páginas para cambiar el orden.",
    holdHint: "Mantén presionada una página y arrástrala.",
    done: (pages: string, size: string) => `Listo: ${pages}, ${size}.`,
    failed: "No se pudo crear el PDF. Vuelve a intentarlo.",
    moved: (number: number, position: number, total: number) => `Página ${number}, posición ${position} de ${total}.`,
    removed: (number: number) => `Página ${number} borrada.`,
    turned: (number: number, angle: number) =>
      angle === 0 ? `Página ${number} sin girar.` : `Página ${number} girada ${angle}°.`,
    restored: "Las páginas volvieron al orden original.",
    suffix: "ordenado",
  },
  pt: {
    pages: (count: number) => (count === 1 ? "1 página" : `${count} páginas`),
    deleted: (count: number) => (count === 1 ? "1 excluída" : `${count} excluídas`),
    reading: "Lendo…",
    list: "Páginas",
    page: (number: number) => `página ${number}`,
    left: "Mover para a esquerda",
    right: "Mover para a direita",
    rotate: "Girar",
    remove: "Excluir",
    reset: "Voltar ao original",
    download: "Baixar PDF",
    dragHint: "Arraste as páginas para mudar a ordem.",
    holdHint: "Toque e segure uma página para arrastá-la.",
    done: (pages: string, size: string) => `Pronto: ${pages}, ${size}.`,
    failed: "Não foi possível criar o PDF. Tente de novo.",
    moved: (number: number, position: number, total: number) => `Página ${number}, posição ${position} de ${total}.`,
    removed: (number: number) => `Página ${number} excluída.`,
    turned: (number: number, angle: number) =>
      angle === 0 ? `Página ${number} sem girar.` : `Página ${number} girada ${angle}°.`,
    restored: "As páginas voltaram à ordem original.",
    suffix: "organizado",
  },
  en: {
    pages: (count: number) => (count === 1 ? "1 page" : `${count} pages`),
    deleted: (count: number) => `${count} deleted`,
    reading: "Reading…",
    list: "Pages",
    page: (number: number) => `page ${number}`,
    left: "Move left",
    right: "Move right",
    rotate: "Rotate",
    remove: "Delete",
    reset: "Back to original",
    download: "Download PDF",
    dragHint: "Drag the pages to change their order.",
    holdHint: "Touch and hold a page, then drag it.",
    done: (pages: string, size: string) => `Done: ${pages}, ${size}.`,
    failed: "The PDF could not be created. Try again.",
    moved: (number: number, position: number, total: number) => `Page ${number}, position ${position} of ${total}.`,
    removed: (number: number) => `Page ${number} deleted.`,
    turned: (number: number, angle: number) =>
      angle === 0 ? `Page ${number} not rotated.` : `Page ${number} rotated ${angle}°.`,
    restored: "The pages are back in their original order.",
    suffix: "organized",
  },
};

type Texts = (typeof texts)[Lang];
type Source = { id: string; file: File };
type EditorProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };
type Ghost = { page: number; rotation: number; left: number; top: number; width: number };
type Drag = { touch: boolean; active: boolean; stop: () => void };
type Result = { plan: PagePlan[]; size?: number; file?: File };

function describe(t: Texts, notice: PlanNotice | null) {
  if (!notice) return "";
  if (notice.kind === "moved") return t.moved(notice.page + 1, notice.position + 1, notice.total);
  if (notice.kind === "removed") return t.removed(notice.page + 1);
  if (notice.kind === "turned") return t.turned(notice.page + 1, notice.rotation);
  return t.restored;
}

export default function PdfOrganize({ lang }: { lang: Lang }) {
  const [source, setSource] = useState<Source | null>(null);

  function open(files: File[]) {
    const file = files[0];
    if (file) setSource({ id: crypto.randomUUID(), file });
  }

  if (!source) return <FileDrop lang={lang} kind="pdf" onFiles={open} />;
  return <Editor key={source.id} lang={lang} file={source.file} onFiles={open} />;
}

function Editor({ lang, file, onFiles }: EditorProps) {
  const t = texts[lang];
  const state = usePdfPages(file, editProblem);

  if (state.status === "ready") {
    return <Organizer lang={lang} file={file} onFiles={onFiles} data={state.data} pages={state.pages} />;
  }
  return (
    <PdfHeader
      lang={lang}
      file={file}
      onFiles={onFiles}
      meta={
        state.status === "loading" ? t.reading : <span className="text-destructive">{pdfProblems[lang][state.problem]}</span>
      }
    />
  );
}

function Organizer({ lang, file, onFiles, data, pages }: EditorProps & { data: Uint8Array; pages: PdfPages }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const count = pages.sizes.length;
  const [state, dispatch] = useReducer(changePlan, count, startPlan);
  const [result, setResult] = useState<Result | null>(null);
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const ghostElement = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const latest = useRef(state.plan);
  const { plan, focus } = state;
  const changed = !isOriginal(plan, count);
  const shown = result?.plan === plan ? result : null;
  const finished = shown?.file;

  useEffect(() => {
    latest.current = plan;
  }, [plan]);

  useEffect(() => {
    const cell = focus ? list.current?.children[focus.position] : undefined;
    if (!focus || !cell) return;
    const buttons = [...cell.querySelectorAll<HTMLButtonElement>("button[data-action]")].filter((button) => !button.disabled);
    (buttons.find((button) => button.dataset.action === focus.action) ?? buttons[0])?.focus();
  }, [focus]);

  useEffect(() => {
    const element = list.current;
    const block = (event: TouchEvent) => {
      if (drag.current?.active) event.preventDefault();
    };
    element?.addEventListener("touchmove", block, { passive: false });
    return () => {
      element?.removeEventListener("touchmove", block);
      drag.current?.stop();
    };
  }, []);

  const act = useCallback((page: number, action: PageAction) => dispatch({ type: "act", page, action }), []);

  const preventMenu = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    if (drag.current?.touch) event.preventDefault();
  }, []);

  const grab = useCallback((event: ReactPointerEvent<HTMLDivElement>, page: number) => {
    if (drag.current || !event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
    const touch = event.pointerType === "touch";
    const box = event.currentTarget.getBoundingClientRect();
    const pointerId = event.pointerId;
    const start = { x: event.clientX, y: event.clientY };
    const pointer = { ...start };
    const offset = { x: start.x - box.left, y: start.y - box.top };
    const before = latest.current;
    const from = before.findIndex((item) => item.index === page);
    const current: Drag = { touch, active: false, stop };
    let frame = 0;
    const timer = touch ? window.setTimeout(activate, 350) : 0;

    if (!touch) {
      event.preventDefault();
      event.currentTarget.setPointerCapture(pointerId);
    }

    function activate() {
      current.active = true;
      setGhost({
        page,
        rotation: before[from]?.rotation ?? 0,
        left: pointer.x - offset.x,
        top: pointer.y - offset.y,
        width: box.width,
      });
      frame = requestAnimationFrame(scroll);
    }

    function hover() {
      const cell = document.elementFromPoint(pointer.x, pointer.y)?.closest<HTMLElement>("[data-page]");
      if (!cell || !list.current?.contains(cell)) return;
      const over = Number(cell.dataset.page);
      if (over !== page) dispatch({ type: "hover", page, over });
    }

    function scroll() {
      const edge = 64;
      const y = Math.min(Math.max(pointer.y, 0), window.innerHeight);
      const speed = y < edge ? y - edge : y > window.innerHeight - edge ? y - window.innerHeight + edge : 0;
      if (speed !== 0) {
        window.scrollBy(0, speed / 4);
        hover();
      }
      frame = requestAnimationFrame(scroll);
    }

    function onMove(moveEvent: PointerEvent) {
      if (moveEvent.pointerId !== pointerId) return;
      if (!touch && moveEvent.buttons === 0) {
        finish(true);
        return;
      }
      pointer.x = moveEvent.clientX;
      pointer.y = moveEvent.clientY;
      if (!current.active) {
        const distance = Math.hypot(pointer.x - start.x, pointer.y - start.y);
        if (touch) {
          if (distance > 8) stop();
          return;
        }
        if (distance < 4) return;
        activate();
      }
      ghostElement.current?.style.setProperty("translate", `${pointer.x - offset.x}px ${pointer.y - offset.y}px`);
      hover();
    }

    function onUp(upEvent: PointerEvent) {
      if (upEvent.pointerId === pointerId) finish(true);
    }

    function onKey(keyEvent: KeyboardEvent) {
      if (keyEvent.key !== "Escape") return;
      keyEvent.preventDefault();
      finish(false);
    }

    function finish(keep: boolean) {
      const { active } = current;
      stop();
      setGhost(null);
      if (active) dispatch(keep ? { type: "drop", page, from } : { type: "restore", plan: before });
    }

    function stop() {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey);
      if (drag.current === current) drag.current = null;
    }

    drag.current = current;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey);
  }, []);

  async function download() {
    try {
      const bytes = await organizePdf(data, plan);
      const organized = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
      saveBlob(organized, organized.name);
      setResult({ plan, size: bytes.length, file: organized });
    } catch {
      setResult({ plan });
    }
  }

  return (
    <div className="grid gap-6">
      <PdfHeader
        lang={lang}
        file={file}
        onFiles={onFiles}
        meta={`${t.pages(count)} · ${formatBytes(file.size, locale)}${plan.length < count ? ` · ${t.deleted(count - plan.length)}` : ""}`}
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={!changed} onClick={download}>
          <DownloadIcon />
          {t.download}
        </Button>
        {changed && (
          <Button variant="ghost" size="lg" onClick={() => dispatch({ type: "reset" })}>
            <Undo2Icon />
            {t.reset}
          </Button>
        )}
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {shown ? (
            shown.size === undefined ? (
              <span className="text-destructive">{t.failed}</span>
            ) : (
              t.done(t.pages(shown.plan.length), formatBytes(shown.size, locale))
            )
          ) : changed ? null : (
            <>
              <span className="pointer-coarse:hidden">{t.dragHint}</span>
              <span className="hidden pointer-coarse:inline">{t.holdHint}</span>
            </>
          )}
        </p>
      </div>
      {finished && <ContinueWith files={() => [finished]} />}
      <p aria-live="polite" className="sr-only">
        {describe(t, state.notice)}
      </p>
      <PageGrid ref={list} aria-label={t.list}>
        {plan.map((item, position) => (
          <OrganizeCell
            key={item.index}
            t={t}
            pages={pages}
            item={item}
            first={position === 0}
            last={position === plan.length - 1}
            single={plan.length === 1}
            dragged={ghost?.page === item.index}
            onAction={act}
            onGrab={grab}
            onMenu={preventMenu}
          />
        ))}
      </PageGrid>
      {ghost && (
        <div
          ref={ghostElement}
          aria-hidden
          className="pointer-events-none fixed top-0 left-0 z-50"
          style={{ width: ghost.width, translate: `${ghost.left}px ${ghost.top}px` }}
        >
          <PageThumbnail pages={pages} index={ghost.page} rotation={ghost.rotation} />
        </div>
      )}
    </div>
  );
}

const OrganizeCell = memo(function OrganizeCell({
  t,
  pages,
  item,
  first,
  last,
  single,
  dragged,
  onAction,
  onGrab,
  onMenu,
}: {
  t: Texts;
  pages: PdfPages;
  item: PagePlan;
  first: boolean;
  last: boolean;
  single: boolean;
  dragged: boolean;
  onAction: (page: number, action: PageAction) => void;
  onGrab: (event: ReactPointerEvent<HTMLDivElement>, page: number) => void;
  onMenu: (event: ReactMouseEvent<HTMLDivElement>) => void;
}) {
  const label = t.page(item.index + 1);
  return (
    <PageCell
      data-page={item.index}
      label={item.index + 1}
      actions={
        <>
          <PageButton
            data-action="left"
            aria-label={`${t.left}: ${label}`}
            disabled={first}
            onClick={() => onAction(item.index, "left")}
          >
            <ArrowLeftIcon />
          </PageButton>
          <PageButton
            data-action="right"
            aria-label={`${t.right}: ${label}`}
            disabled={last}
            onClick={() => onAction(item.index, "right")}
          >
            <ArrowRightIcon />
          </PageButton>
          <PageButton data-action="rotate" aria-label={`${t.rotate}: ${label}`} onClick={() => onAction(item.index, "rotate")}>
            <RotateCwIcon />
          </PageButton>
          <PageButton
            data-action="delete"
            aria-label={`${t.remove}: ${label}`}
            disabled={single}
            onClick={() => onAction(item.index, "delete")}
          >
            <Trash2Icon />
          </PageButton>
        </>
      }
    >
      <PageThumbnail
        pages={pages}
        index={item.index}
        rotation={item.rotation}
        className={cn(
          "cursor-grab touch-manipulation select-none [-webkit-touch-callout:none]",
          dragged && "cursor-grabbing opacity-40",
        )}
        onPointerDown={(event) => onGrab(event, item.index)}
        onContextMenu={onMenu}
      />
    </PageCell>
  );
});
