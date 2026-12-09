import { cn } from "cn";
import { Button } from "~/components/ui/button";
import { Working } from "~/components/working";
import { useMessages } from "~/i18n/context";
import { formatBytes } from "~/lib/files";
import type { ModelState } from "~/lib/model";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";

export function modelProgress(model: ModelState) {
  return model.state === "downloading" && model.total > 0 ? model.loaded / model.total : null;
}

export function ModelWorking({
  lang,
  model,
  className,
  onCancel,
  onRetry,
}: {
  lang: Lang;
  model: ModelState;
  className?: string;
  onCancel?: () => void;
  onRetry?: () => void;
}) {
  const messages = useMessages();
  const t = messages.components.modelStatus;
  const locale = useNumberLocale(lang);

  if (model.state === "failed") {
    return (
      <div role="alert" className={cn("grid place-content-center justify-items-center gap-3 p-6 text-center", className)}>
        <p className="max-w-xs text-sm text-pretty text-destructive">{t.problems[model.problem]}</p>
        {onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            {messages.app.retry}
          </Button>
        )}
      </div>
    );
  }

  if (model.state === "downloading") {
    const { loaded, total } = model;
    return (
      <Working
        className={className}
        title={t.downloading}
        detail={total > 0 ? t.downloaded(formatNumber(loaded / 1048576, locale, 1), formatBytes(total, locale)) : undefined}
        value={modelProgress(model)}
        onCancel={onCancel}
      />
    );
  }

  return <Working className={className} title={t.preparing} onCancel={onCancel} />;
}
