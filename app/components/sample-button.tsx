import { useState } from "react";
import { LoaderCircleIcon } from "~/components/icons";
import { useToolPage } from "~/components/tool-host";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { useVisitorView } from "~/lib/country";
import type { FileKind } from "~/lib/file-kinds";
import { useSlow } from "~/lib/paint";
import { toolById } from "~/lib/registry";
import { openSample, sampleNames, samplesFit } from "~/lib/samples";

export function SampleButton({ kinds, onFiles }: { kinds?: readonly FileKind[]; onFiles: (files: File[]) => void }) {
  const t = useMessages().components.fileDrop;
  const page = useToolPage();
  const view = useVisitorView();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const slow = useSlow(loading);
  const names = page.id ? sampleNames(toolById(page.id).sample, view) : [];
  if (names.length === 0 || !samplesFit(names, kinds)) return null;

  async function open() {
    setFailed(false);
    setLoading(true);
    try {
      onFiles(await openSample(names));
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button data-sample="" variant="ghost" size="lg" className="text-muted-foreground hover:text-foreground offline:hidden" disabled={loading} aria-busy={loading || undefined} onClick={open}>
        {slow && <LoaderCircleIcon aria-hidden className="animate-spin motion-reduce:animate-none" />}
        {t.sample}
      </Button>
      {failed && (
        <p role="alert" className="basis-full text-center text-sm text-destructive">
          {t.sampleFailed}
        </p>
      )}
    </>
  );
}
