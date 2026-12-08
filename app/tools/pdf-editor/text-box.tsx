import { cn } from "cn";
import { type CSSProperties, type RefObject, useLayoutEffect } from "react";
import { useMessages } from "~/i18n/context";
import type { Size } from "~/lib/geometry";
import { baselineShift, cssFamily, lineHeight } from "./fonts";
import type { TextAnnotation } from "./logic";

const pad = 3;

export function textLook(annotation: TextAnnotation): CSSProperties {
  return {
    fontFamily: cssFamily(annotation.font),
    fontWeight: annotation.bold ? 700 : 400,
    fontStyle: annotation.italic ? "italic" : "normal",
    textAlign: annotation.align,
    color: annotation.color,
    lineHeight,
    letterSpacing: "normal",
    wordSpacing: "normal",
    fontKerning: "none",
    fontVariantLigatures: "none",
  };
}

export function textSpot(annotation: TextAnnotation, page: Size): CSSProperties {
  const inset = (pad / page.width) * 100;
  return { left: `calc(${annotation.x * 100}% - ${inset}cqw)`, top: `calc(${annotation.y * 100}% - ${inset}cqw)` };
}

export function textBoxStyle(annotation: TextAnnotation, page: Size): CSSProperties {
  const exact = `${(annotation.size / page.width) * 100}cqw`;
  return {
    ...textLook(annotation),
    padding: `${(pad / page.width) * 100}cqw`,
    fontSize: annotation.edit ? exact : `max(9px, ${exact})`,
  };
}

export function TextLines({ annotation }: { annotation: TextAnnotation }) {
  return (
    <span className="relative block whitespace-pre" style={{ top: `${baselineShift(annotation)}em` }}>
      {annotation.text}
    </span>
  );
}

export function TextEditor({
  annotation,
  page,
  across,
  input,
  onChange,
  onDone,
}: {
  annotation: TextAnnotation;
  page: Size;
  across: number;
  input: RefObject<HTMLTextAreaElement | null>;
  onChange: (text: string) => void;
  onDone: () => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  const exact = (annotation.size / page.width) * across;
  const shown = annotation.edit && exact > 0 ? exact : Math.max(9, exact);
  const scale = shown / 16;
  const inset = (pad / page.width) * across;
  const look = textLook(annotation);

  useLayoutEffect(() => {
    const node = input.current;
    if (!node) return;
    node.focus({ preventScroll: true });
    node.setSelectionRange(node.value.length, node.value.length);
  }, [input]);

  return (
    <div
      data-editor=""
      onPointerDown={(event) => event.stopPropagation()}
      className="absolute z-10 origin-top-left cursor-text touch-manipulation"
      style={{ left: `calc(${annotation.x * 100}% - ${inset}px)`, top: `calc(${annotation.y * 100}% - ${inset}px)`, transform: `scale(${scale})` }}
    >
      <div
        className={cn("grid rounded-xs outline-dashed outline-brand", annotation.cover && "bg-white")}
        style={{ padding: inset / scale, outlineWidth: 1.5 / scale, outlineOffset: 1 / scale }}
      >
        <span aria-hidden className="invisible col-start-1 row-start-1 block whitespace-pre" style={{ ...look, fontSize: 16 }}>
          {`${annotation.text || t.writeHere}​`}
        </span>
        <textarea
          ref={input}
          value={annotation.text}
          rows={1}
          wrap="off"
          spellCheck={false}
          aria-label={t.items.text}
          placeholder={t.writeHere}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            onDone();
          }}
          className="relative col-start-1 row-start-1 size-full min-w-0 resize-none overflow-hidden border-0 bg-transparent p-0 whitespace-pre outline-none placeholder:text-foreground/35"
          style={{ ...look, fontSize: 16, top: `${baselineShift(annotation)}em` }}
        />
      </div>
    </div>
  );
}
