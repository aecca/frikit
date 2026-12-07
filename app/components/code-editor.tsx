import { cn } from "cn";
import { type ComponentProps, type CSSProperties, type Ref, type UIEvent, useMemo, useRef } from "react";
import { Tokens } from "~/components/code-view";
import { type CodeLanguage, splitTokensByLine, tokenizeCode } from "~/lib/highlight";

const type = "font-mono text-base leading-6 [tab-size:2] md:text-[13px] md:leading-5";
const row = "h-6 md:h-5";

type Props = Omit<ComponentProps<"textarea">, "value" | "onChange" | "children" | "ref"> & {
  value: string;
  onValueChange: (value: string) => void;
  language: CodeLanguage;
  mark?: number;
  textareaRef?: Ref<HTMLTextAreaElement>;
};

export function CodeEditor({ value, onValueChange, language, mark, className, textareaRef, ...props }: Props) {
  const lines = useMemo(() => splitTokensByLine(tokenizeCode(value, language)), [value, language]);
  const numbers = useMemo(() => Array.from({ length: lines.length }, (_, index) => index + 1), [lines.length]);
  const text = useRef<HTMLDivElement>(null);
  const gutter = useRef<HTMLDivElement>(null);

  function follow(event: UIEvent<HTMLTextAreaElement>) {
    const { scrollLeft, scrollTop } = event.currentTarget;
    text.current?.style.setProperty("translate", `${-scrollLeft}px ${-scrollTop}px`);
    gutter.current?.style.setProperty("translate", `0 ${-scrollTop}px`);
  }

  return (
    <div
      className={cn(
        "flex overflow-hidden rounded-lg border border-input bg-card transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20",
        mark !== undefined && "border-destructive/50",
        className,
      )}
      style={{ "--digits": String(numbers.length).length } as CSSProperties}
    >
      <div aria-hidden className="shrink-0 overflow-hidden border-r bg-muted/40 select-none">
        <div ref={gutter} className={cn(type, "min-w-[calc(var(--digits)*1ch+1.25rem)] py-2.5 pr-2.5 pl-2 text-right text-muted-foreground/55 tabular-nums")}>
          {numbers.map((number) => (
            <div key={number} className={cn(row, number === mark && "font-medium text-destructive")}>
              {number}
            </div>
          ))}
        </div>
      </div>
      <div className="relative min-w-0 flex-1">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div ref={text} className={cn(type, "w-max min-w-full py-2.5 whitespace-pre")}>
            {numbers.map((number) => (
              <div key={number} className={cn(row, "px-3", number === mark && "bg-destructive/10")}>
                <Tokens tokens={lines[number - 1]} />
              </div>
            ))}
          </div>
        </div>
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          onScroll={follow}
          wrap="off"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-invalid={mark !== undefined ? true : undefined}
          className={cn(
            type,
            "absolute inset-0 size-full resize-none overflow-auto bg-transparent px-3 py-2.5 whitespace-pre text-transparent caret-foreground outline-none selection:bg-ring/25 placeholder:text-muted-foreground",
          )}
          {...props}
        />
      </div>
    </div>
  );
}

export function replaceText(area: HTMLTextAreaElement | null, next: string, fallback: (value: string) => void) {
  if (!area) {
    fallback(next);
    return;
  }
  area.focus({ preventScroll: true });
  area.select();
  if (!document.execCommand("insertText", false, next)) fallback(next);
  area.setSelectionRange(0, 0);
  area.scrollTop = 0;
}
