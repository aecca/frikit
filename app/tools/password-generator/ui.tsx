import { cn } from "cn";
import { RefreshCwIcon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { Slider } from "~/components/ui/slider";
import type { Lang } from "~/lib/paths";
import { type CharacterSet, characterSets, entropyBits, generatePassword, lengthRange, strength } from "./logic";

const texts = {
  es: {
    length: "Largo",
    characters: "Caracteres",
    sets: { upper: "Mayúsculas", lower: "Minúsculas", digits: "Números", symbols: "Símbolos" },
    lookAlikes: "Sin caracteres que se confunden",
    another: "Generar otra",
    strength: { weak: "Débil", strong: "Segura", veryStrong: "Muy segura" },
  },
  pt: {
    length: "Tamanho",
    characters: "Caracteres",
    sets: { upper: "Maiúsculas", lower: "Minúsculas", digits: "Números", symbols: "Símbolos" },
    lookAlikes: "Sem caracteres que se confundem",
    another: "Gerar outra",
    strength: { weak: "Fraca", strong: "Segura", veryStrong: "Muito segura" },
  },
  en: {
    length: "Length",
    characters: "Characters",
    sets: { upper: "Uppercase", lower: "Lowercase", digits: "Numbers", symbols: "Symbols" },
    lookAlikes: "Avoid look-alike characters",
    another: "New password",
    strength: { weak: "Weak", strong: "Strong", veryStrong: "Very strong" },
  },
};

export default function PasswordGenerator({ lang }: { lang: Lang }) {
  const t = texts[lang];
  const id = useId();
  const [length, setLength] = useState(16);
  const [sets, setSets] = useState<CharacterSet[]>(characterSets);
  const [avoidLookAlikes, setAvoidLookAlikes] = useState(true);
  const [password, setPassword] = useState("");
  const level = strength(entropyBits({ length, sets, avoidLookAlikes }));

  useEffect(() => {
    setPassword(generatePassword({ length, sets, avoidLookAlikes }));
  }, [length, sets, avoidLookAlikes]);

  function toggle(set: CharacterSet, on: boolean) {
    setSets((current) => characterSets.filter((other) => (other === set ? on : current.includes(other))));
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
            onValueChange={(value) => setLength(Array.isArray(value) ? value[0] : value)}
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
                  checked={sets.includes(set)}
                  disabled={sets.length === 1 && sets.includes(set)}
                  onCheckedChange={(checked) => toggle(set, checked === true)}
                />
                {t.sets[set]}
              </Label>
            ))}
          </div>
          <Label className="flex w-fit items-center gap-2 font-normal">
            <Checkbox checked={avoidLookAlikes} onCheckedChange={(checked) => setAvoidLookAlikes(checked === true)} />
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
            {password}
          </output>
          <p
            className={cn("mt-2 text-sm font-medium", level === "weak" ? "text-destructive" : "text-success")}
          >
            {t.strength[level]}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <CopyButton lang={lang} value={password} />
          <Button
            variant="outline"
            onClick={() => setPassword(generatePassword({ length, sets, avoidLookAlikes }))}
          >
            <RefreshCwIcon />
            {t.another}
          </Button>
        </div>
      </div>
    </div>
  );
}
