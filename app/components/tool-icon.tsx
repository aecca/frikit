import { toolGlyphs, type ToolGlyph } from "~/lib/glyphs";
import { tone } from "~/lib/tone";
import type { Category, ToolInfo } from "~/lib/types";

const categoryGlyphs: Record<Category, ToolGlyph> = {
  pdf: "file-pdf",
  images: "image",
  media: "play",
  text: "text-align-left",
  data: "stack",
  calculators: "calculator",
  documents: "folder-user",
  generators: "qr-code",
  dev: "code",
};

type Props = { className?: string } & ({ tool: Pick<ToolInfo, "icon" | "category"> } | { category: Category } | { glyph: ToolGlyph });

function glyphOf(props: Props) {
  if ("tool" in props) return props.tool.icon;
  if ("category" in props) return categoryGlyphs[props.category];
  return props.glyph;
}

function categoryOf(props: Props) {
  if ("tool" in props) return props.tool.category;
  if ("category" in props) return props.category;
  return undefined;
}

export function ToolIcon(props: Props) {
  const category = categoryOf(props);
  return (
    <svg viewBox="0 0 256 256" fill="currentColor" aria-hidden className={props.className} style={category ? tone(category) : undefined}>
      <path d={toolGlyphs[glyphOf(props)]} />
    </svg>
  );
}
