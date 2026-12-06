import { cn } from "cn";
import { useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { StatusMark } from "~/components/status-mark";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { useMessages } from "~/i18n/context";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { useSettledProblem } from "~/lib/settled-problem";
import { type Color, contrast, formatColor, formats, opaqueHex, parseColor } from "./logic";

type Field = { text: string; color: Color };

const names = { hex: "HEX", rgb: "RGB", hsl: "HSL", oklch: "OKLCH" };

function start(text: string): Field {
  const color = parseColor(text);
  if (!color) throw new Error(`Bad default color ${text}`);
  return { text, color };
}

function ColorField({
  label,
  pickLabel,
  field,
  invalid,
  onChange,
}: {
  label: string;
  pickLabel: string;
  field: Field;
  invalid: boolean;
  onChange: (field: Field) => void;
}) {
  const t = useMessages().tools["color-converter"].ui;
  const id = useId();
  const swatch = formatColor(field.color).hex;

  function change(text: string) {
    onChange({ text, color: parseColor(text) ?? field.color });
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <span
          className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-input has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/20"
          style={{ backgroundColor: swatch }}
        >
          <input
            type="color"
            aria-label={pickLabel}
            value={opaqueHex(field.color)}
            onChange={(event) => change(event.target.value)}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </span>
        <Input
          id={id}
          value={field.text}
          onChange={(event) => change(event.target.value)}
          placeholder={t.placeholder}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={invalid || undefined}
          aria-describedby={`${id}-problem`}
          className="max-w-md font-mono md:text-[15px]"
        />
      </div>
      <p id={`${id}-problem`} aria-live="polite" className="text-sm text-destructive empty:hidden">
        {invalid ? t.invalid : ""}
      </p>
    </div>
  );
}

function Verdict({ ok }: { ok: boolean }) {
  const t = useMessages().tools["color-converter"].ui;
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden="true">
        <StatusMark ok={ok} label="" />
      </span>
      {ok ? t.pass : t.fail}
    </span>
  );
}

export default function ColorConverter({ lang }: { lang: Lang }) {
  const t = useMessages().tools["color-converter"].ui;
  const locale = useNumberLocale(lang);
  const [main, setMain] = useState(() => start("#0f766e"));
  const [background, setBackground] = useState(() => start("#ffffff"));
  const shown = formatColor(main.color);
  const result = contrast(main.color, background.color);
  const backgroundHex = formatColor(background.color).hex;
  const mainInvalid = useSettledProblem(parseColor(main.text) === null, main.text);
  const backgroundInvalid = useSettledProblem(parseColor(background.text) === null, background.text);

  return (
    <div className="grid gap-12">
      <div className="grid gap-5">
        <ColorField label={t.color} pickLabel={t.pickColor} field={main} invalid={mainInvalid} onChange={setMain} />
        <dl className={cn("divide-y border-y transition-opacity duration-200", mainInvalid && "opacity-50")}>
          {formats.map((format) => (
            <div key={format} className="flex items-center gap-4 py-2.5">
              <dt className="w-16 shrink-0 text-sm text-muted-foreground">{names[format]}</dt>
              <dd className="min-w-0 flex-1 font-mono text-[14px] break-all">{shown[format]}</dd>
              <dd>
                <CopyButton size="sm" value={shown[format]} />
              </dd>
            </div>
          ))}
        </dl>
        {!main.color.inGamut && <p className="text-sm text-muted-foreground">{t.outside}</p>}
      </div>
      <section aria-label={t.contrast} className="grid gap-5">
        <ColorField
          label={t.background}
          pickLabel={t.pickBackground}
          field={background}
          invalid={backgroundInvalid}
          onChange={setBackground}
        />
        <div
          className={cn(
            "grid gap-6 transition-opacity duration-200 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-10",
            (mainInvalid || backgroundInvalid) && "opacity-50",
          )}
        >
          <div className="overflow-hidden rounded-xl border bg-white">
            <div className="grid gap-1 px-5 py-6" style={{ backgroundColor: backgroundHex, color: shown.hex }}>
              <p className="text-base">{t.normal}</p>
              <p className="text-2xl">{t.large}</p>
            </div>
          </div>
          <div className="grid gap-4">
            <p className="text-3xl font-semibold tracking-tight tabular-nums">{`${formatNumber(result.ratio, locale)}:1`}</p>
            <table className="text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <td />
                  <th scope="col" className="pr-6 pb-2 font-normal">
                    {t.normal}
                  </th>
                  <th scope="col" className="pb-2 font-normal">
                    {t.large}
                  </th>
                </tr>
              </thead>
              <tbody>
                {(["aa", "aaa"] as const).map((level) => (
                  <tr key={level}>
                    <th scope="row" className="py-1.5 pr-6 text-left font-medium">
                      {level.toUpperCase()}
                    </th>
                    <td className="py-1.5 pr-6">
                      <Verdict ok={result[level].normal} />
                    </td>
                    <td className="py-1.5">
                      <Verdict ok={result[level].large} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
