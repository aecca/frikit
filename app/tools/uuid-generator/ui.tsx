import { cn } from "cn";
import { useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, RefreshCwIcon } from "~/components/icons";
import { NumberField } from "~/components/number-field";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { formatNumber, parseNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { useRandomValue } from "~/lib/random";
import { countRange, fileName, formatUuid, generateUuids, isCount, type UuidVersion, uuidFile, versions } from "./logic";

type Batch = { version: UuidVersion; uuids: string[] };

const empty: Batch = { version: "v4", uuids: [] };

function firstBatch(): Batch {
  return { version: "v4", uuids: generateUuids("v4", 1) };
}

export default function UuidGenerator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["uuid-generator"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [version, setVersion] = useState<UuidVersion>("v4");
  const [countText, setCountText] = useState("1");
  const [uppercase, setUppercase] = useState(false);
  const [hyphens, setHyphens] = useState(true);
  const [made, setMade] = useState<Batch | null>(null);
  const first = useRandomValue(firstBatch, empty);
  const countOf = (text: string) => {
    const parsed = parseNumber(text, locale);
    return isCount(parsed) ? parsed : null;
  };
  const count = countOf(countText);
  const batch = made ?? first;

  function chooseVersion(next: UuidVersion) {
    setVersion(next);
    if (count !== null) setMade({ version: next, uuids: generateUuids(next, count) });
  }

  function changeCount(text: string) {
    setCountText(text);
    const next = countOf(text);
    if (next !== null && next !== count) setMade({ version, uuids: generateUuids(version, next) });
  }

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
              onValueChange={chooseVersion}
              options={versions.map((value) => ({ value, label: value }))}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-count`}>{t.count}</Label>
            <NumberField
              id={`${id}-count`}
              value={countText}
              onChange={changeCount}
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
          {shown.map((uuid) => (
            <li key={uuid}>{uuid}</li>
          ))}
        </ol>
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyButton value={shown.join("\n")} label={single ? undefined : t.copyAll} />
        <Button variant="outline" disabled={shown.length === 0} onClick={() => saveBlob(uuidFile(shown), fileName(batch.version))}>
          <DownloadIcon />
          {t.download}
        </Button>
        <Button
          variant="outline"
          onClick={() => setMade({ version, uuids: generateUuids(version, count ?? (batch.uuids.length || 1)) })}
        >
          <RefreshCwIcon />
          {t.another(count ?? batch.uuids.length)}
        </Button>
      </div>
    </div>
  );
}
