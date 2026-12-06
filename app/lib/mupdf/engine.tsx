import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { useModel } from "~/lib/model";
import { openPdfEngine } from "./client";

const engineSize = () => Promise.resolve(10_410_000);

export function usePdfEngine(needed: boolean) {
  return useModel({ open: openPdfEngine, size: engineSize, needed });
}

export function PdfEngineStatus({ engine }: { engine: ReturnType<typeof usePdfEngine> }) {
  const { app, pdfEngine } = useMessages();
  const { model } = engine;
  if (model.state === "downloading" || model.state === "preparing") {
    return <JobProgress label={pdfEngine.preparing} value={null} />;
  }
  if (model.state !== "failed") return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="text-sm text-destructive">{app.toolFailed}</p>
      <Button variant="outline" onClick={engine.retry}>
        {app.retry}
      </Button>
    </div>
  );
}
