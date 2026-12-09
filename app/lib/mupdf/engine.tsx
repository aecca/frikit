import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { Working } from "~/components/working";
import { useLang, useMessages } from "~/i18n/context";
import { formatBytes } from "~/lib/files";
import { useModel } from "~/lib/model";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useSlow } from "~/lib/paint";
import { engineBytes, openPdfEngine } from "./client";

type OpenOptions = Parameters<typeof openPdfEngine>[0];

const engineSize = () => Promise.resolve(engineBytes);

async function openCompressionEngine(options: OpenOptions) {
  const engine = await openPdfEngine(options);
  try {
    await engine.loadCodecs();
  } catch (error) {
    engine.close();
    throw error;
  }
  return engine;
}

export function usePdfEngine(needed: boolean) {
  return useModel({ open: openPdfEngine, size: engineSize, needed });
}

export function useCompressionEngine(needed: boolean) {
  return useModel({ open: openCompressionEngine, size: engineSize, needed });
}

type Engine = ReturnType<typeof usePdfEngine>;

export function useEngineProgress({ model }: Engine) {
  const { pdfEngine } = useMessages();
  const locale = useNumberLocale(useLang());
  if (model.state === "downloading") {
    const known = model.total > 0;
    return {
      title: pdfEngine.downloading,
      detail: known ? pdfEngine.downloaded(formatNumber(model.loaded / 1048576, locale, 1), formatBytes(model.total, locale)) : pdfEngine.firstTime,
      value: known ? Math.min(1, model.loaded / model.total) : null,
    };
  }
  if (model.state === "preparing") return { title: pdfEngine.starting, detail: undefined, value: null };
  return null;
}

export function useEngineWorking(engine: Engine) {
  const progress = useEngineProgress(engine);
  const late = useSlow(progress !== null);
  if (!progress || !late) return null;
  return <Working title={progress.title} detail={progress.detail} value={progress.value} />;
}

export function PdfEngineFailure({ engine }: { engine: Engine }) {
  const { app } = useMessages();
  const { model } = engine;
  if (model.state !== "failed") return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="text-sm text-destructive">{model.problem === "offline" ? app.offlineFirstUse : app.toolFailed}</p>
      <Button variant="outline" onClick={engine.retry}>
        {app.retry}
      </Button>
    </div>
  );
}

export function PdfEngineStatus({ engine }: { engine: Engine }) {
  const progress = useEngineProgress(engine);
  if (progress) return <JobProgress label={progress.title} value={progress.value} />;
  return <PdfEngineFailure engine={engine} />;
}
