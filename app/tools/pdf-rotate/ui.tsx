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
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { editProblem, pdfBlob, pdfName } from "~/lib/pdf-edit";
import { changeTurns, rotatePdf, startTurns, type TurnNotice } from "./logic";

type Texts = Messages["tools"]["pdf-rotate"]["ui"];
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
  const messages = useMessages();
  const t = messages.tools["pdf-rotate"].ui;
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
        state.status === "loading" ? t.reading : <span className="text-destructive">{messages.pdfProblems[state.problem]}</span>
      }
    />
  );
}

function Rotator({ lang, file, onFiles, data, pages }: EditorProps & { data: Uint8Array; pages: PdfPages }) {
  const t = useMessages().tools["pdf-rotate"].ui;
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
          <RotateCell key={`page-${index + 1}`} t={t} pages={pages} index={index} turn={turn} onTurn={turnPage} />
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
