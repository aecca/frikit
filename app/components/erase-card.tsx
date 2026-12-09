import { useState } from "react";
import { Trash2Icon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { useMessages } from "~/i18n/context";
import { eraseEverything } from "~/lib/saved";

export function EraseCard() {
  const t = useMessages().settings.device;
  const [step, setStep] = useState<"idle" | "confirm" | "erasing">("idle");

  async function erase() {
    setStep("erasing");
    await eraseEverything();
    window.location.reload();
  }

  return (
    <section aria-labelledby="erase-heading" className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl border bg-card p-5 sm:p-6">
      <div className="grid min-w-0 flex-1 basis-64 gap-1">
        <h2 id="erase-heading" className="text-[15px] font-semibold">
          {t.eraseTitle}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">{step === "idle" ? t.eraseHint : t.eraseNote}</p>
      </div>
      {step === "idle" ? (
        <Button variant="outline" onClick={() => setStep("confirm")}>
          <Trash2Icon aria-hidden />
          {t.erase}
        </Button>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" disabled={step === "erasing"} onClick={() => void erase()}>
            {t.confirm}
          </Button>
          <Button variant="ghost" disabled={step === "erasing"} onClick={() => setStep("idle")}>
            {t.cancel}
          </Button>
        </div>
      )}
    </section>
  );
}
