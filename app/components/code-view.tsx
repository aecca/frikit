import { cn } from "cn";
import { type CSSProperties, useEffect, useMemo } from "react";
import { type CodeLanguage, type CodeToken, splitTokensByLine, type TokenKind, tokenizeCode } from "~/lib/highlight";
import { keyed } from "~/lib/keys";
import { useVisibleRows } from "~/lib/visible-rows";

export const tokenClass: Record<TokenKind, string> = {
  plain: "text-foreground",
  key: "text-[var(--syn-key)]",
  string: "text-[var(--syn-string)]",
  number: "text-[var(--syn-number)]",
  keyword: "font-medium text-[var(--syn-keyword)]",
  boolean: "font-medium text-[var(--syn-bool)]",
  comment: "italic text-[var(--syn-comment)]",
  punct: "text-[var(--syn-punct)]",
  tag: "font-medium text-[var(--syn-tag)]",
  attr: "text-[var(--syn-key)]",
};

const lineHeight = 20;
const eagerLimit = 80_000;

const frame =
  "overflow-auto rounded-xl border bg-card font-mono text-[13px] outline-none focus-visible:ring-3 focus-visible:ring-ring/20";

export function Tokens({ tokens }: { tokens: readonly CodeToken[] }) {
  return keyed(tokens, (token) => `${token.kind}${token.value.length}`).map(({ key, item }) => (
    <span key={key} className={tokenClass[item.kind]}>
      {item.value}
    </span>
  ));
}

function rawLines(code: string) {
  const lines = code.replace(/\r\n?/g, "\n").split("\n");
  if (lines.length > 1 && lines.at(-1) === "") lines.pop();
  return lines;
}

type Props = {
  code: string;
  language: CodeLanguage;
  lineNumbers?: boolean;
  wrap?: boolean;
  mark?: number;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
};

function Numbered({ code, language, mark, ariaLabel, className }: Props) {
  const lines = useMemo(() => rawLines(code), [code]);
  const eager = useMemo(
    () => (code.length <= eagerLimit ? splitTokensByLine(tokenizeCode(code.replace(/\r\n?/g, "\n"), language)) : null),
    [code, language],
  );
  const { ref, start, end, before, after } = useVisibleRows<HTMLDivElement>(lines.length, lineHeight);
  const gutter = { width: `calc(${String(lines.length).length}ch + 1.75rem)` } as CSSProperties;

  useEffect(() => {
    const node = ref.current;
    if (!node || !mark) return;
    node.scrollTop = Math.max(0, (mark - 4) * lineHeight);
  }, [mark, ref]);

  return (
    <div ref={ref} role="region" aria-label={ariaLabel} tabIndex={0} className={cn(frame, "leading-5", className)}>
      <div className="min-w-fit" style={{ paddingTop: before + 12, paddingBottom: after + 12 }}>
        {lines.slice(start, end).map((text, offset) => {
          const number = start + offset + 1;
          const marked = number === mark;
          return (
            <div key={number} className={cn("flex h-5 whitespace-pre", marked && "bg-destructive/10")}>
              <span
                aria-hidden
                style={gutter}
                className={cn(
                  "sticky left-0 shrink-0 bg-card pr-3.5 text-right text-muted-foreground/55 tabular-nums select-none",
                  marked && "bg-[color-mix(in_oklch,var(--destructive)_10%,var(--card))] text-destructive",
                )}
              >
                {number}
              </span>
              <code className="pr-6">
                <Tokens tokens={eager?.[number - 1] ?? tokenizeCode(text, language)} />
              </code>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function CodeView(props: Props) {
  const { code, language, lineNumbers = false, wrap = false, placeholder, ariaLabel, className } = props;
  const tokens = useMemo(() => (lineNumbers && !wrap ? [] : tokenizeCode(code, language)), [code, language, lineNumbers, wrap]);

  if (!code) {
    return (
      <div aria-label={ariaLabel} className={cn("overflow-auto rounded-xl border bg-card p-4 font-sans text-sm text-muted-foreground", className)}>
        {placeholder}
      </div>
    );
  }

  if (lineNumbers && !wrap) return <Numbered {...props} />;

  return (
    <pre
      aria-label={ariaLabel}
      tabIndex={0}
      className={cn(frame, "p-4 leading-relaxed [tab-size:2]", wrap ? "break-all whitespace-pre-wrap" : "whitespace-pre", className)}
    >
      <code>
        <Tokens tokens={tokens} />
      </code>
    </pre>
  );
}
