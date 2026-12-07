import { type ReactNode, useEffect, useRef, useState } from "react";

export function Chart({
  label,
  height,
  className,
  children,
}: {
  label: string;
  height: number;
  className?: string;
  children: (width: number) => ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={className}>
      <svg
        role="img"
        aria-label={label}
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block overflow-visible text-[11px] tabular-nums select-none"
      >
        {children(width)}
      </svg>
    </div>
  );
}

export function gutter(labels: string[]) {
  return Math.ceil(Math.max(1, ...labels.map((label) => label.length)) * 6.4) + 10;
}

export function tickCount(length: number, spacing = 72) {
  return Math.max(2, Math.min(10, Math.floor(length / spacing)));
}

export function GridY({
  ticks,
  y,
  left,
  right,
  format,
}: {
  ticks: number[];
  y: (value: number) => number;
  left: number;
  right: number;
  format: (value: number) => string;
}) {
  return ticks.map((tick) => (
    <g key={tick}>
      <line x1={left} x2={right} y1={y(tick)} y2={y(tick)} stroke="currentColor" strokeOpacity={tick === 0 ? 0.3 : 0.1} />
      <text x={left - 8} y={y(tick)} dy="0.32em" textAnchor="end" fill="currentColor" fillOpacity="0.6">
        {format(tick)}
      </text>
    </g>
  ));
}

export function TicksX({
  ticks,
  x,
  y,
  format,
  grid,
}: {
  ticks: number[];
  x: (value: number) => number;
  y: number;
  format: (value: number) => string;
  grid?: { top: number; bottom: number };
}) {
  return ticks.map((tick) => (
    <g key={tick}>
      {grid && <line x1={x(tick)} x2={x(tick)} y1={grid.top} y2={grid.bottom} stroke="currentColor" strokeOpacity="0.1" />}
      <text x={x(tick)} y={y} dy="1em" textAnchor="middle" fill="currentColor" fillOpacity="0.6">
        {format(tick)}
      </text>
    </g>
  ));
}

export function LegendItem({ color, mark = "line", children }: { color: string; mark?: "line" | "dash" | "dot"; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <svg aria-hidden width="16" height="10" className="shrink-0">
        {mark === "dot" ? (
          <circle cx="8" cy="5" r="4" fill={color} />
        ) : (
          <line x1="1" x2="15" y1="5" y2="5" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeDasharray={mark === "dash" ? "3 3" : undefined} />
        )}
      </svg>
      {children}
    </span>
  );
}
