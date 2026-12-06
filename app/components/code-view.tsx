import { cn } from "cn";
import { useMemo } from "react";
import { type CodeLanguage, splitTokensByLine, type TokenKind, tokenizeCode } from "~/lib/highlight";

const tokenClass: Record<TokenKind, string> = {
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

export function CodeView({
  code,
  language,
  lineNumbers = false,
  wrap = false,
  placeholder,
  ariaLabel,
  className,
}: {
  code: string;
  language: CodeLanguage;
  lineNumbers?: boolean;
  wrap?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const lines = useMemo(() => {
    if (!code) return [];
    const tokens = tokenizeCode(code, language);
    return lineNumbers ? splitTokensByLine(tokens) : [tokens];
  }, [code, language, lineNumbers]);

  if (!code) {
    return (
      <div
        aria-label={ariaLabel}
        className={cn(
          "overflow-auto rounded-lg border bg-card p-4 font-sans text-sm text-muted-foreground",
          className,
        )}
      >
        {placeholder}
      </div>
    );
  }

  return (
    <pre
      aria-label={ariaLabel}
      tabIndex={0}
      className={cn(
        "overflow-auto rounded-lg border bg-card font-mono text-[13px] leading-relaxed [tab-size:2] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        lineNumbers ? "py-3" : "p-4",
        wrap ? "whitespace-pre-wrap break-all" : "whitespace-pre",
        className,
      )}
    >
      {lineNumbers ? (
        <code className="grid">
          {lines.map((line, lineIndex) => (
            <span key={lineIndex} className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-3 px-3 hover:bg-muted/35">
              <span aria-hidden className="text-right text-[12px] text-muted-foreground/60 tabular-nums select-none">
                {lineIndex + 1}
              </span>
              <span>
                {line.length === 0 ? "\u200B" : line.map((tok, tIdx) => (
                  <span key={tIdx} className={tokenClass[tok.kind]}>
                    {tok.value}
                  </span>
                ))}
              </span>
            </span>
          ))}
        </code>
      ) : (
        <code>
          {lines[0].map((tok, tIdx) => (
            <span key={tIdx} className={tokenClass[tok.kind]}>
              {tok.value}
            </span>
          ))}
        </code>
      )}
    </pre>
  );
}
