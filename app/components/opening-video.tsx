import { FileDrop } from "~/components/file-drop";
import { FilmIcon } from "~/components/icons";
import { Canvas, CanvasBar, CanvasProblem, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { formatBytes } from "~/lib/files";
import { mediaProblem } from "~/lib/media/problems";
import type { MediaProblem } from "~/lib/media/types";
import { useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";

export function OpeningVideo({
  lang,
  file,
  problem,
  onFiles,
}: {
  lang: Lang;
  file: File;
  problem?: MediaProblem;
  onFiles: (files: File[]) => void;
}) {
  const messages = useMessages();
  const locale = useNumberLocale(lang);

  return (
    <Workspace>
      <Canvas aria-label={file.name}>
        <CanvasBar title={file.name} meta={formatBytes(file.size, locale)}>
          <FileDrop lang={lang} kind="video" compact onFiles={onFiles} />
        </CanvasBar>
        {problem ? (
          <CanvasProblem icon={<FilmIcon />}>{mediaProblem(messages.mediaProblems, problem, "video")}</CanvasProblem>
        ) : (
          <div className="grid min-h-56 flex-1 place-items-center text-sm text-muted-foreground">
            {messages.components.clipEditor.reading}
          </div>
        )}
      </Canvas>
    </Workspace>
  );
}
