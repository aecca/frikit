import { type ReactNode, useId } from "react";
import type { Family } from "./fonts";
import type { Box, Page } from "./layout";

const families: Record<Family, string> = {
  sans: "Helvetica, Arial, 'Liberation Sans', sans-serif",
  serif: "'Times New Roman', Times, 'Liberation Serif', serif",
  mono: "'Courier New', Courier, 'Liberation Mono', monospace",
};

export function PagePicture({ page, images, label }: { page: Page; images: readonly (string | null)[]; label: string }) {
  const id = useId().replace(/[^\w-]/g, "");
  const clips = new Map<string, { name: string; box: Box }>();
  const clipOf = (box: Box) => {
    const key = `${box.x.toFixed(2)} ${box.y.toFixed(2)} ${box.width.toFixed(2)} ${box.height.toFixed(2)}`;
    let found = clips.get(key);
    if (!found) {
      found = { name: `${id}-${clips.size}`, box };
      clips.set(key, found);
    }
    return `url(#${found.name})`;
  };
  const shapes: ReactNode[] = page.marks.map((mark, index) => {
    if (mark.kind === "fill") return <rect key={index} x={mark.box.x} y={mark.box.y} width={mark.box.width} height={mark.box.height} fill={mark.color} />;
    if (mark.kind === "line") {
      return (
        <line
          key={index}
          x1={mark.x1}
          y1={mark.y1}
          x2={mark.x2}
          y2={mark.y2}
          stroke={mark.color}
          strokeWidth={mark.width}
          strokeDasharray={mark.dash ? mark.dash.join(" ") : undefined}
          strokeLinecap={mark.dash ? "butt" : "square"}
        />
      );
    }
    if (mark.kind === "image") {
      const url = images[mark.image];
      if (!url) return null;
      return (
        <image
          key={index}
          href={url}
          x={mark.box.x}
          y={mark.box.y}
          width={mark.box.width}
          height={mark.box.height}
          preserveAspectRatio="none"
          clipPath={clipOf(mark.clip)}
        />
      );
    }
    const text = (
      <text
        key={index}
        x={mark.x}
        y={mark.y}
        fontSize={mark.size}
        fontFamily={families[mark.face.family]}
        fontWeight={mark.face.bold ? 700 : 400}
        fontStyle={mark.face.italic ? "italic" : undefined}
        fill={mark.color}
        textLength={mark.width > 0 ? mark.width : undefined}
        lengthAdjust="spacingAndGlyphs"
        transform={mark.angle ? `rotate(${-mark.angle} ${mark.x} ${mark.y})` : undefined}
        clipPath={mark.clip && !mark.angle ? clipOf(mark.clip) : undefined}
        style={{ whiteSpace: "pre", fontKerning: "none" }}
      >
        {mark.text}
      </text>
    );
    return mark.clip && mark.angle ? (
      <g key={index} clipPath={clipOf(mark.clip)}>
        {text}
      </g>
    ) : (
      text
    );
  });
  return (
    <svg viewBox={`0 0 ${page.width} ${page.height}`} role="img" aria-label={label} className="block h-auto w-full select-none">
      <defs>
        {[...clips.values()].map(({ name, box }) => (
          <clipPath key={name} id={name}>
            <rect x={box.x} y={box.y} width={box.width} height={box.height} />
          </clipPath>
        ))}
      </defs>
      {shapes}
    </svg>
  );
}
