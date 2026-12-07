import { useMemo, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, ImageIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import type { Lang } from "~/lib/paths";
import { type DiagramMode, parseDiagram, renderDiagramSvg, sampleDiagrams } from "./logic";

export default function DiagramEditor({ lang: _lang }: { lang: Lang }) {
  const texts = useMessages().tools["diagram-editor"];
  const t = texts.ui;
  const [preset, setPreset] = useState<DiagramMode>("er");
  const [source, setSource] = useState(sampleDiagrams.er);

  const model = useMemo(() => parseDiagram(source), [source]);
  const svg = useMemo(() => renderDiagramSvg(model), [model]);

  function pickPreset(next: DiagramMode) {
    setPreset(next);
    setSource(sampleDiagrams[next]);
  }

  function downloadSvg() {
    if (!svg) return;
    saveBlob(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), "diagrama.svg");
  }

  async function downloadPng() {
    if (!svg) return;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = url;
      });
      const scale = 2;
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, img.naturalWidth * scale);
      canvas.height = Math.max(1, img.naturalHeight * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#fafaf9";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      canvas.width = 0;
      canvas.height = 0;
      if (png) saveBlob(png, "diagrama.png");
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            aria-label={t.templatesLabel}
            value={preset}
            onValueChange={pickPreset}
            options={[
              { value: "flowchart", label: t.modes.flowchart },
              { value: "sequence", label: t.modes.sequence },
              { value: "er", label: t.modes.er },
            ]}
          />
          {svg && <CopyButton value={svg} label={t.copySvg} size="sm" />}
        </div>

        <div className="grid min-h-[20rem] flex-1 place-items-center overflow-auto rounded-xl border bg-[#fafaf9] p-4">
          {svg ? (
            <div className="w-full max-w-full overflow-auto [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
          ) : (
            <p className="text-sm text-muted-foreground">{t.empty}</p>
          )}
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.sourceLabel}>
          <Textarea
            aria-label={t.sourceLabel}
            rows={15}
            spellCheck={false}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            className="min-h-[20rem] font-mono text-xs leading-relaxed"
          />
          <p className="text-xs text-pretty text-muted-foreground">{t.syntaxHint}</p>
        </PanelGroup>

        <PanelResult>
          <MainButton size="lg" className="w-full" disabled={!svg} onClick={downloadSvg}>
            <DownloadIcon />
            {t.downloadSvg}
          </MainButton>
          <Button variant="outline" size="sm" className="w-full" disabled={!svg} onClick={() => void downloadPng()}>
            <ImageIcon />
            {t.downloadPng}
          </Button>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
