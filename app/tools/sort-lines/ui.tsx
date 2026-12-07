import { useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { Undo2Icon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { useMessages } from "~/i18n/context";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type SortOptions, type SortOrder, sortLines, sortOrders } from "./logic";

type Toggle = Exclude<keyof SortOptions, "order">;
export type Summary = { lines: number; duplicates: number; empty: number };
export type Count = (value: number) => string;

const toggles: Toggle[] = ["removeDuplicates", "removeEmpty", "ignoreCase"];

export default function SortLines({ lang }: { lang: Lang }) {
  const t = useMessages().tools["sort-lines"].ui;
  const id = useId();
  const locale = useNumberLocale(lang);
  const [text, setText] = useState("");
  const [previous, setPrevious] = useState<string | null>(null);
  const [order, setOrder] = useState<SortOrder>("az");
  const [options, setOptions] = useState<Record<Toggle, boolean>>({
    removeDuplicates: true,
    removeEmpty: true,
    ignoreCase: true,
  });
  const [summary, setSummary] = useState<Summary | null>(null);

  function sort() {
    const result = sortLines(text, { order, ...options }, lang);
    setSummary(result);
    if (result.text === text) return;
    setPrevious(text);
    setText(result.text);
  }

  return (
    <div className="grid gap-4">
      <label htmlFor={id} className="sr-only">
        {t.label}
      </label>
      <Textarea
        id={id}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setPrevious(null);
          setSummary(null);
        }}
        placeholder={t.placeholder}
        className="min-h-64 p-4 md:text-base"
      />
      <div className="grid gap-2">
        <span id={`${id}-order`} className="text-sm font-medium">
          {t.order}
        </span>
        <SegmentedControl
          aria-labelledby={`${id}-order`}
          value={order}
          onValueChange={(value) => {
            setOrder(value);
            setSummary(null);
          }}
          options={sortOrders.map((value) => ({ value, label: t.orders[value] }))}
        />
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {toggles.map((toggle) => (
          <Label key={toggle} className="flex w-fit items-center gap-2 font-normal">
            <Checkbox
              checked={options[toggle]}
              onCheckedChange={(checked) => {
                setOptions({ ...options, [toggle]: checked === true });
                setSummary(null);
              }}
            />
            {t.toggles[toggle]}
          </Label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <MainButton disabled={!text} onClick={sort}>
          {t.sort}
        </MainButton>
        <div className="ml-auto flex items-center gap-2">
          {previous !== null && (
            <Button
              variant="ghost"
              onClick={() => {
                setText(previous);
                setPrevious(null);
                setSummary(null);
              }}
            >
              <Undo2Icon />
              {t.undo}
            </Button>
          )}
          <CopyButton value={text} />
        </div>
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
        {summary && t.summary(summary, (value) => formatNumber(value, locale))}
      </p>
    </div>
  );
}
