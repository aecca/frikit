import { CheckIcon } from "lucide-react";
import { JobProgress } from "~/components/job-progress";
import { Button } from "~/components/ui/button";
import { formatBytes } from "~/lib/files";
import { ui } from "~/lib/i18n";
import type { ModelState } from "~/lib/model";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";

const texts = {
  es: {
    firstTime: (size?: string) => `La primera vez se descarga el modelo${size ? ` (${size})` : ""}. Después funciona sin conexión.`,
    ready: "Modelo listo. Funciona sin conexión.",
    downloading: "Descargando el modelo…",
    downloaded: (loaded: string, total: string) => `${loaded} de ${total}`,
    preparing: "Preparando el modelo…",
    problems: {
      offline: "Sin conexión. Conéctate a internet para descargar el modelo.",
      download: "No se pudo descargar el modelo. Revisa tu conexión.",
      load: "Tu navegador no pudo abrir el modelo.",
    },
  },
  pt: {
    firstTime: (size?: string) => `Na primeira vez, o modelo é baixado${size ? ` (${size})` : ""}. Depois funciona sem conexão.`,
    ready: "Modelo pronto. Funciona sem conexão.",
    downloading: "Baixando o modelo…",
    downloaded: (loaded: string, total: string) => `${loaded} de ${total}`,
    preparing: "Preparando o modelo…",
    problems: {
      offline: "Sem conexão. Conecte-se à internet para baixar o modelo.",
      download: "Não foi possível baixar o modelo. Verifique sua conexão.",
      load: "Seu navegador não conseguiu abrir o modelo.",
    },
  },
  en: {
    firstTime: (size?: string) => `The first time, the model is downloaded${size ? ` (${size})` : ""}. After that it works offline.`,
    ready: "Model ready. It works offline.",
    downloading: "Downloading the model…",
    downloaded: (loaded: string, total: string) => `${loaded} of ${total}`,
    preparing: "Preparing the model…",
    problems: {
      offline: "You're offline. Connect to the internet to download the model.",
      download: "The model could not be downloaded. Check your connection.",
      load: "Your browser could not open the model.",
    },
  },
} satisfies Record<Lang, unknown>;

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
  const t = texts[lang];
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
          lang={lang}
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
      return <JobProgress lang={lang} label={t.preparing} value={null} />;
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
            {ui[lang].retry}
          </Button>
        </div>
      );
  }
}
