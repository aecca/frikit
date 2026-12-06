import { CheckIcon } from "lucide-react";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { formatBytes } from "~/lib/files";
import type { ModelState } from "~/lib/model";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";

export function ModelStatus({
  lang,
  model,
  size,
  onRetry,
  onCancel,
}: {
  lang: Lang;
  model: ModelState;
  size?: number;
  onRetry: () => void;
  onCancel?: () => void;
}) {
  const messages = useMessages();
  const t = messages.components.modelStatus;
  const locale = useNumberLocale(lang);

  switch (model.state) {
    case "idle":
      return (
        <p className="text-sm text-muted-foreground tabular-nums">
          {t.firstTime(size === undefined ? undefined : formatBytes(size, locale))}
        </p>
      );
    case "downloading":
      return (
        <JobProgress
          label={
            model.total > 0
              ? `${t.downloading} ${t.downloaded(formatNumber(model.loaded / 1048576, locale, 1), formatBytes(model.total, locale))}`
              : t.downloading
          }
          value={model.total > 0 ? model.loaded / model.total : 0}
          onCancel={onCancel}
        />
      );
    case "preparing":
      return <JobProgress label={t.preparing} value={null} />;
    case "ready":
      return (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <CheckIcon className="size-4 text-success" />
          {t.ready}
        </p>
      );
    case "failed":
      return (
        <div role="alert" className="grid justify-items-start gap-3">
          <p className="text-sm text-destructive">{t.problems[model.problem]}</p>
          <Button variant="outline" onClick={onRetry}>
            {messages.app.retry}
          </Button>
        </div>
      );
  }
}
