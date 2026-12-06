import { Button } from "~/components/ui/button";
import { Progress, ProgressLabel, ProgressValue } from "~/components/ui/progress";
import type { Lang } from "~/lib/paths";

const texts = {
  es: { cancel: "Cancelar" },
  pt: { cancel: "Cancelar" },
  en: { cancel: "Cancel" },
} satisfies Record<Lang, Record<string, string>>;

export function JobProgress({
  lang,
  label,
  value,
  onCancel,
}: {
  lang: Lang;
  label: string;
  value: number | null;
  onCancel?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <Progress value={value === null ? null : Math.round(value * 100)} className="w-full max-w-80 gap-2">
        <ProgressLabel className="font-normal text-muted-foreground">{label}</ProgressLabel>
        {value !== null && <ProgressValue />}
      </Progress>
      {onCancel && (
        <Button variant="outline" onClick={onCancel}>
          {texts[lang].cancel}
        </Button>
      )}
    </div>
  );
}
