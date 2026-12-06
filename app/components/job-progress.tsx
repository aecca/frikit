import { Button } from "~/components/ui/button";
import { Progress, ProgressLabel, ProgressValue } from "~/components/ui/progress";
import { useMessages } from "~/i18n/context";

export function JobProgress({ label, value, onCancel }: { label: string; value: number | null; onCancel?: () => void }) {
  const t = useMessages().components.jobProgress;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <Progress value={value === null ? null : Math.round(value * 100)} className="w-full max-w-80 gap-2">
        <ProgressLabel className="font-normal text-muted-foreground">{label}</ProgressLabel>
        {value !== null && <ProgressValue />}
      </Progress>
      {onCancel && (
        <Button variant="outline" onClick={onCancel}>
          {t.cancel}
        </Button>
      )}
    </div>
  );
}
