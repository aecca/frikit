import { useState } from "react";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { CheckSitemap } from "./check-view";
import { CreateSitemap } from "./create-view";

type Mode = "create" | "check";

export default function SitemapGenerator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["sitemap-generator"].ui;
  const [mode, setMode] = useState<Mode>("create");
  const options = [
    { value: "create" as const, label: t.modes.create },
    { value: "check" as const, label: t.modes.check },
  ];
  return (
    <div className="grid gap-6">
      <SegmentedControl aria-label={t.mode} value={mode} onValueChange={setMode} options={options} />
      {mode === "create" ? <CreateSitemap lang={lang} /> : <CheckSitemap lang={lang} />}
    </div>
  );
}
