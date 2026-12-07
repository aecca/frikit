import { cn } from "cn";
import { useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { RefreshCwIcon } from "~/components/icons";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Slider } from "~/components/ui/slider";
import { useMessages } from "~/i18n/context";
import type { Lang } from "~/lib/paths";
import { useRandomValue } from "~/lib/random";
import {
  type CharacterSet,
  characterSets,
  entropyBits,
  generatePassword,
  lengthRange,
  type PasswordOptions,
  strength,
} from "./logic";

const defaultOptions: PasswordOptions = { length: 16, sets: characterSets, avoidLookAlikes: true };

export default function PasswordGenerator({ lang }: { lang: Lang }) {
  const t = useMessages().tools["password-generator"].ui;
  const id = useId();
  const [options, setOptions] = useState<PasswordOptions>(defaultOptions);
  const [password, setPassword] = useState<string | null>(null);
  const first = useRandomValue(() => generatePassword(defaultOptions), "");
  const { length, sets, avoidLookAlikes } = options;
  const chosen = new Set(sets);
  const shown = password ?? first;
  const level = strength(entropyBits(options));

  function change(next: Partial<PasswordOptions>) {
    const changed = { ...options, ...next };
    setOptions(changed);
    setPassword(generatePassword(changed));
  }

  function toggle(set: CharacterSet, on: boolean) {
    change({ sets: characterSets.filter((other) => (other === set ? on : chosen.has(other))) });
  }

  return (
    <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_20rem] md:gap-12">
      <div className="grid content-start gap-8">
        <div className="grid gap-3">
          <div className="flex items-center justify-between text-sm">
            <span id={`${id}-length`} className="font-medium">
              {t.length}
            </span>
            <span className="text-muted-foreground tabular-nums">{length}</span>
          </div>
          <Slider
            aria-labelledby={`${id}-length`}
            min={lengthRange.min}
            max={lengthRange.max}
            step={1}
            value={[length]}
            onValueChange={(value) => change({ length: Array.isArray(value) ? value[0] : value })}
            className="py-1.5"
          />
        </div>
        <div role="group" aria-labelledby={`${id}-characters`} className="grid gap-3">
          <span id={`${id}-characters`} className="text-sm font-medium">
            {t.characters}
          </span>
          <div className="grid grid-cols-2 gap-x-6 gap-y-3">
            {characterSets.map((set) => (
              <Label key={set} className="flex w-fit items-center gap-2 font-normal">
                <Checkbox
                  checked={chosen.has(set)}
                  disabled={sets.length === 1 && chosen.has(set)}
                  onCheckedChange={(checked) => toggle(set, checked === true)}
                />
                {t.sets[set]}
              </Label>
            ))}
          </div>
          <Label className="flex w-fit items-center gap-2 font-normal">
            <Checkbox checked={avoidLookAlikes} onCheckedChange={(checked) => change({ avoidLookAlikes: checked === true })} />
            {t.lookAlikes}
          </Label>
        </div>
      </div>
      <div className="grid content-start gap-3 md:sticky md:top-6">
        <div className="rounded-xl border bg-card p-5">
          <output
            aria-live="off"
            translate="no"
            className="block min-h-8 text-2xl leading-8 font-medium break-all"
          >
            {shown}
          </output>
          <p
            className={cn("mt-2 text-sm font-medium", level === "weak" ? "text-destructive" : "text-success")}
          >
            {t.strength[level]}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <CopyButton value={shown} />
          <Button variant="outline" onClick={() => setPassword(generatePassword(options))}>
            <RefreshCwIcon />
            {t.another}
          </Button>
        </div>
      </div>
    </div>
  );
}
