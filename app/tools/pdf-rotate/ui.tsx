import { DownloadIcon, RotateCcwIcon, RotateCwIcon } from "lucide-react";
import { memo, useCallback, useReducer, useState } from "react";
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
import { changeTurns, rotatePdf, startTurns, type TurnNotice } from "./logic";

const texts = {
  es: {
    pages: (count: number) => (count === 1 ? "1 página" : `${count} páginas`),
    rotated: (count: number) => (count === 1 ? "1 girada" : `${count} giradas`),
    reading: "Leyendo…",
    list: "Páginas",
    page: (number: number) => `página ${number}`,
    rotate: "Girar",
    allLeft: "Girar todas a la izquierda",
    allRight: "Girar todas a la derecha",
    download: "Descargar PDF",
    clickHint: "Haz clic en una página para girarla.",
    tapHint: "Toca una página para girarla.",
    done: (pages: string, size: string) => `Listo: ${pages}, ${size}.`,
    failed: "No se pudo crear el PDF. Vuelve a intentarlo.",
    turned: (number: number, angle: number) =>
      angle === 0 ? `Página ${number} sin girar.` : `Página ${number} girada ${angle}°.`,
    turnedLeft: "Todas las páginas giradas a la izquierda.",
    turnedRight: "Todas las páginas giradas a la derecha.",
    suffix: "rotado",
  },
  pt: {
    pages: (count: number) => (count === 1 ? "1 página" : `${count} páginas`),
    rotated: (count: number) => (count === 1 ? "1 girada" : `${count} giradas`),
    reading: "Lendo…",
    list: "Páginas",
    page: (number: number) => `página ${number}`,
    rotate: "Girar",
    allLeft: "Girar todas para a esquerda",
    allRight: "Girar todas para a direita",
    download: "Baixar PDF",
    clickHint: "Clique em uma página para girá-la.",
    tapHint: "Toque em uma página para girá-la.",
    done: (pages: string, size: string) => `Pronto: ${pages}, ${size}.`,
    failed: "Não foi possível criar o PDF. Tente de novo.",
    turned: (number: number, angle: number) =>
      angle === 0 ? `Página ${number} sem girar.` : `Página ${number} girada ${angle}°.`,
    turnedLeft: "Todas as páginas giradas para a esquerda.",
    turnedRight: "Todas as páginas giradas para a direita.",
    suffix: "girado",
  },
  en: {
    pages: (count: number) => (count === 1 ? "1 page" : `${count} pages`),
    rotated: (count: number) => `${count} rotated`,
    reading: "Reading…",
    list: "Pages",
    page: (number: number) => `page ${number}`,
    rotate: "Rotate",
    allLeft: "Rotate all left",
    allRight: "Rotate all right",
    download: "Download PDF",
    clickHint: "Click a page to rotate it.",
    tapHint: "Tap a page to rotate it.",
    done: (pages: string, size: string) => `Done: ${pages}, ${size}.`,
    failed: "The PDF could not be created. Try again.",
    turned: (number: number, angle: number) =>
      angle === 0 ? `Page ${number} not rotated.` : `Page ${number} rotated ${angle}°.`,
    turnedLeft: "All pages rotated left.",
    turnedRight: "All pages rotated right.",
    suffix: "rotated",
  },
};

type Texts = (typeof texts)[Lang];
type Source = { id: string; file: File };
type EditorProps = { lang: Lang; file: File; onFiles: (files: File[]) => void };
type Result = { turns: number[]; size?: number; file?: File };

function describe(t: Texts, notice: TurnNotice | null) {
  if (!notice) return "";
  if (notice.kind === "page") return t.turned(notice.page + 1, notice.rotation);
  return notice.by < 0 ? t.turnedLeft : t.turnedRight;
}

export default function PdfRotate({ lang }: { lang: Lang }) {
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
    return <Rotator lang={lang} file={file} onFiles={onFiles} data={state.data} pages={state.pages} />;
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

function Rotator({ lang, file, onFiles, data, pages }: EditorProps & { data: Uint8Array; pages: PdfPages }) {
  const t = texts[lang];
  const locale = useNumberLocale(lang);
  const [state, dispatch] = useReducer(changeTurns, pages.sizes.length, startTurns);
  const [result, setResult] = useState<Result | null>(null);
  const { turns } = state;
  const rotated = turns.filter((turn) => turn !== 0).length;
  const shown = result?.turns === turns ? result : null;
  const finished = shown?.file;
  const turnPage = useCallback((page: number) => dispatch({ type: "page", page }), []);

  async function download() {
    try {
      const bytes = await rotatePdf(data, turns);
      const rotatedFile = new File([pdfBlob(bytes)], pdfName(file.name, t.suffix), { type: "application/pdf" });
      saveBlob(rotatedFile, rotatedFile.name);
      setResult({ turns, size: bytes.length, file: rotatedFile });
    } catch {
      setResult({ turns });
    }
  }

  return (
    <div className="grid gap-6">
      <PdfHeader
        lang={lang}
        file={file}
        onFiles={onFiles}
        meta={`${t.pages(turns.length)} · ${formatBytes(file.size, locale)}${rotated > 0 ? ` · ${t.rotated(rotated)}` : ""}`}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => dispatch({ type: "all", by: -90 })}>
          <RotateCcwIcon />
          {t.allLeft}
        </Button>
        <Button variant="outline" onClick={() => dispatch({ type: "all", by: 90 })}>
          <RotateCwIcon />
          {t.allRight}
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button size="lg" disabled={rotated === 0} onClick={download}>
          <DownloadIcon />
          {t.download}
        </Button>
        <p aria-live="polite" className="text-sm text-muted-foreground">
          {shown ? (
            shown.size === undefined ? (
              <span className="text-destructive">{t.failed}</span>
            ) : (
              t.done(t.pages(shown.turns.length), formatBytes(shown.size, locale))
            )
          ) : rotated === 0 ? (
            <>
              <span className="pointer-coarse:hidden">{t.clickHint}</span>
              <span className="hidden pointer-coarse:inline">{t.tapHint}</span>
            </>
          ) : null}
        </p>
      </div>
      {finished && <ContinueWith files={() => [finished]} />}
      <p aria-live="polite" className="sr-only">
        {describe(t, state.notice)}
      </p>
      <PageGrid aria-label={t.list}>
        {turns.map((turn, index) => (
          <RotateCell key={index} t={t} pages={pages} index={index} turn={turn} onTurn={turnPage} />
        ))}
      </PageGrid>
    </div>
  );
}

const RotateCell = memo(function RotateCell({
  t,
  pages,
  index,
  turn,
  onTurn,
}: {
  t: Texts;
  pages: PdfPages;
  index: number;
  turn: number;
  onTurn: (page: number) => void;
}) {
  return (
    <PageCell
      label={index + 1}
      actions={
        <PageButton aria-label={`${t.rotate}: ${t.page(index + 1)}`} onClick={() => onTurn(index)}>
          <RotateCwIcon />
        </PageButton>
      }
    >
      <PageThumbnail
        pages={pages}
        index={index}
        rotation={turn}
        className="cursor-pointer select-none"
        onClick={() => onTurn(index)}
      />
    </PageCell>
  );
});
