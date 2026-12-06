import { Undo2Icon } from "lucide-react";
import { useId, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type SortOptions, type SortOrder, sortLines, sortOrders } from "./logic";

type Toggle = Exclude<keyof SortOptions, "order">;
type Summary = { lines: number; duplicates: number; empty: number };
type Count = (value: number) => string;

const toggles: Toggle[] = ["removeDuplicates", "removeEmpty", "ignoreCase"];

const texts = {
  es: {
    label: "Lista",
    placeholder: "Escribe o pega tu lista, un elemento por línea",
    order: "Orden",
    orders: { az: "A → Z", za: "Z → A", random: "Al azar", none: "Como está" },
    toggles: {
      removeDuplicates: "Quitar repetidas",
      removeEmpty: "Quitar líneas vacías",
      ignoreCase: "Ignorar mayúsculas y tildes",
    },
    sort: "Ordenar",
    undo: "Deshacer",
    summary: ({ lines, duplicates, empty }: Summary, count: Count) => {
      const removed = [
        ...(duplicates ? [`${count(duplicates)} ${duplicates === 1 ? "repetida" : "repetidas"}`] : []),
        ...(empty ? [`${count(empty)} ${empty === 1 ? "vacía" : "vacías"}`] : []),
      ];
      const total = `${count(lines)} ${lines === 1 ? "línea" : "líneas"}`;
      if (removed.length === 0) return total;
      const verb = removed.length === 1 && duplicates + empty === 1 ? "se quitó" : "se quitaron";
      return `${total} · ${verb} ${removed.join(" y ")}`;
    },
  },
  pt: {
    label: "Lista",
    placeholder: "Digite ou cole sua lista, um item por linha",
    order: "Ordem",
    orders: { az: "A → Z", za: "Z → A", random: "Aleatória", none: "Como está" },
    toggles: {
      removeDuplicates: "Remover repetidas",
      removeEmpty: "Remover linhas vazias",
      ignoreCase: "Ignorar maiúsculas e acentos",
    },
    sort: "Ordenar",
    undo: "Desfazer",
    summary: ({ lines, duplicates, empty }: Summary, count: Count) => {
      const removed = [
        ...(duplicates ? [`${count(duplicates)} ${duplicates === 1 ? "repetida" : "repetidas"}`] : []),
        ...(empty ? [`${count(empty)} ${empty === 1 ? "vazia" : "vazias"}`] : []),
      ];
      const total = `${count(lines)} ${lines === 1 ? "linha" : "linhas"}`;
      if (removed.length === 0) return total;
      const verb = removed.length === 1 && duplicates + empty === 1 ? "foi removida" : "foram removidas";
      return `${total} · ${verb} ${removed.join(" e ")}`;
    },
  },
  en: {
    label: "List",
    placeholder: "Type or paste your list, one item per line",
    order: "Order",
    orders: { az: "A → Z", za: "Z → A", random: "Random", none: "As is" },
    toggles: {
      removeDuplicates: "Remove duplicates",
      removeEmpty: "Remove empty lines",
      ignoreCase: "Ignore case and accents",
    },
    sort: "Sort",
    undo: "Undo",
    summary: ({ lines, duplicates, empty }: Summary, count: Count) => {
      const removed = [
        ...(duplicates ? [`${count(duplicates)} ${duplicates === 1 ? "duplicate" : "duplicates"}`] : []),
        ...(empty ? [`${count(empty)} ${empty === 1 ? "empty line" : "empty lines"}`] : []),
      ];
      const total = `${count(lines)} ${lines === 1 ? "line" : "lines"}`;
      return removed.length === 0 ? total : `${total} · removed ${removed.join(" and ")}`;
    },
  },
};

export default function SortLines({ lang }: { lang: Lang }) {
  const t = texts[lang];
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
        <Button disabled={!text} onClick={sort}>
          {t.sort}
        </Button>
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
          <CopyButton lang={lang} value={text} />
        </div>
      </div>
      <p aria-live="polite" className="text-sm text-muted-foreground tabular-nums">
        {summary && t.summary(summary, (value) => formatNumber(value, locale))}
      </p>
    </div>
  );
}
