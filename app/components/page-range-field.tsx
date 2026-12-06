import { type ReactNode, useId } from "react";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { PanelGroup } from "~/components/workspace";
import type { QuickRange, RangeTexts } from "~/lib/page-choice";

export function PageRangeField({
  texts,
  value,
  invalid,
  describedBy,
  quick,
  onChange,
  children,
}: {
  texts: RangeTexts;
  value: string;
  invalid: boolean;
  describedBy: string;
  quick: readonly QuickRange[];
  onChange: (text: string) => void;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <PanelGroup label={texts.label} labelId={id}>
      <Input
        aria-labelledby={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="1-3, 5, 8-10"
        autoComplete="off"
        spellCheck={false}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className="tabular-nums"
      />
      <div className="-mx-2 flex flex-wrap">
        {quick.map((item) => (
          <Button key={item.label} variant="ghost" size="sm" className="text-muted-foreground" onClick={() => onChange(item.text)}>
            {item.label}
          </Button>
        ))}
      </div>
      {children}
    </PanelGroup>
  );
}
