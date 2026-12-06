import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { ui } from "~/lib/i18n";
import { useModel } from "~/lib/model";
import type { Lang } from "~/lib/paths";
import { openPdfEngine } from "./client";

const texts = {
  es: { preparing: "Preparando…" },
  pt: { preparing: "Preparando…" },
  en: { preparing: "Getting ready…" },
} satisfies Record<Lang, Record<string, string>>;

const engineSize = () => Promise.resolve(10_410_000);

export function usePdfEngine(needed: boolean) {
  return useModel({ open: openPdfEngine, size: engineSize, needed });
}

export function PdfEngineStatus({ lang, engine }: { lang: Lang; engine: ReturnType<typeof usePdfEngine> }) {
  const { model } = engine;
  if (model.state === "downloading" || model.state === "preparing") {
    return <JobProgress lang={lang} label={texts[lang].preparing} value={null} />;
  }
  if (model.state !== "failed") return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="text-sm text-destructive">{ui[lang].toolFailed}</p>
      <Button variant="outline" onClick={engine.retry}>
        {ui[lang].retry}
      </Button>
    </div>
  );
}
