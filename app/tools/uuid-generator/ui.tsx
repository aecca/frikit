import { cn } from "cn";
import { DownloadIcon, RefreshCwIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { saveBlob } from "~/lib/download";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { countRange, fileName, formatUuid, generateUuids, isCount, type UuidVersion, uuidFile, versions } from "./logic";

type Batch = { version: UuidVersion; uuids: string[] };

const texts = {
  es: {
    version: "Versión",
    hints: {
      v4: "Totalmente aleatorio. Es el más usado.",
      v7: "Empieza con la fecha y hora de creación, así se ordenan solos.",
    },
    count: "Cantidad",
    range: (min: string, max: string) => `Elige un número del ${min} al ${max}.`,
    uppercase: "Mayúsculas",
    noHyphens: "Sin guiones",
    result: "UUID generados",
    copyAll: "Copiar todo",
    download: "Descargar .txt",
    another: (count: number) => (count === 1 ? "Generar otro" : "Generar otros"),
  },
  pt: {
    version: "Versão",
    hints: {
      v4: "Totalmente aleatório. É o mais usado.",
      v7: "Começa com a data e hora de criação, então já saem em ordem.",
    },
    count: "Quantidade",
    range: (min: string, max: string) => `Escolha um número de ${min} a ${max}.`,
    uppercase: "Maiúsculas",
    noHyphens: "Sem hifens",
    result: "UUIDs gerados",
    copyAll: "Copiar tudo",
    download: "Baixar .txt",
    another: (count: number) => (count === 1 ? "Gerar outro" : "Gerar outros"),
  },
  en: {
    version: "Version",
    hints: {
      v4: "Fully random. The most widely used.",
      v7: "Starts with the date and time it was made, so they sort themselves.",
    },
    count: "How many",
    range: (min: string, max: string) => `Choose a number from ${min} to ${max}.`,
    uppercase: "Uppercase",
    noHyphens: "No hyphens",
    result: "Generated UUIDs",
    copyAll: "Copy all",
    download: "Download .txt",
    another: (count: number) => (count === 1 ? "New UUID" : "New UUIDs"),
  },
};

export default function UuidGenerator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const locale = useNumberLocale(lang);
  const [version, setVersion] = useState<UuidVersion>("v4");
  const [countText, setCountText] = useState("1");
  const [uppercase, setUppercase] = useState(false);
  const [hyphens, setHyphens] = useState(true);
  const [batch, setBatch] = useState<Batch>({ version: "v4", uuids: [] });
  const parsed = parseNumber(countText, locale);
  const count = isCount(parsed) ? parsed : null;

  useEffect(() => {
    if (count !== null) setBatch({ version, uuids: generateUuids(version, count) });
  }, [version, count]);

  const shown = batch.uuids.map((uuid) => formatUuid(uuid, { uppercase, hyphens }));
  const single = shown.length === 1;

  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-5">
          <div className="grid gap-2">
            <span id={`${id}-version`} className="text-sm leading-none font-medium">
              {t.version}
            </span>
            <SegmentedControl
              aria-labelledby={`${id}-version`}
              value={version}
              onValueChange={setVersion}
              options={versions.map((value) => ({ value, label: value }))}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-count`}>{t.count}</Label>
            <NumberField
              id={`${id}-count`}
              value={countText}
              onChange={setCountText}
              inputMode="numeric"
              aria-invalid={count === null}
              aria-describedby={count === null ? `${id}-range` : undefined}
              className="h-9.5 w-24 text-left"
            />
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-3 pb-2.5">
            <Label className="font-normal">
              <Checkbox checked={uppercase} onCheckedChange={(checked) => setUppercase(checked === true)} />
              {t.uppercase}
            </Label>
            <Label className="font-normal">
              <Checkbox checked={!hyphens} onCheckedChange={(checked) => setHyphens(checked !== true)} />
              {t.noHyphens}
            </Label>
          </div>
        </div>
        {count === null ? (
          <p id={`${id}-range`} className="text-sm text-destructive">
            {t.range(formatNumber(countRange.min, locale), formatNumber(countRange.max, locale))}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">{t.hints[version]}</p>
        )}
      </div>
      <div className="rounded-xl border bg-card">
        <ol
          aria-label={t.result}
          translate="no"
          className={cn(
            "font-mono break-all",
            single ? "min-h-18 p-5 text-lg leading-8 sm:text-2xl" : "max-h-96 overflow-y-auto px-5 py-4 text-sm leading-7",
          )}
        >
          {shown.map((uuid, index) => (
            <li key={index}>{uuid}</li>
          ))}
        </ol>
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyButton lang={lang} value={shown.join("\n")} label={single ? undefined : t.copyAll} />
        <Button variant="outline" disabled={shown.length === 0} onClick={() => saveBlob(uuidFile(shown), fileName(batch.version))}>
          <DownloadIcon />
          {t.download}
        </Button>
        <Button
          variant="outline"
          onClick={() => setBatch({ version, uuids: generateUuids(version, count ?? (batch.uuids.length || 1)) })}
        >
          <RefreshCwIcon />
          {t.another(count ?? batch.uuids.length)}
        </Button>
      </div>
    </div>
  );
}
