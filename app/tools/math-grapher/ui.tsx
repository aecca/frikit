import { useMemo, useRef, useState } from "react";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, MinusIcon, PlusIcon, RotateCcwIcon } from "~/components/icons";
import { LinkButton } from "~/components/link-button";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { useLinkState } from "~/lib/link-state";
import { tryEvaluateMath } from "~/lib/math-eval";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Angle, type Bounds, linkFields, start, valuesFrom } from "./link";
import { definiteIntegral, findRoots, numericalDerivative, sampleFunction } from "./logic";

const W = 760;
const H = 460;
const SERIES_COLORS = ["var(--brand)", "var(--chart-1)", "var(--chart-3)"];

export default function MathGrapher({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["math-grapher"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const svgRef = useRef<SVGSVGElement>(null);

  const [angleMode, setAngleMode] = useState<Angle>(start.angle);
  const [calcExpr, setCalcExpr] = useState(start.calc);
  const [f1, setF1] = useState(start.f);
  const [f2, setF2] = useState(start.g);
  const [f3, setF3] = useState(start.h);

  const [bounds, setBounds] = useState<Bounds>(start.view);
  const [x0Text, setX0Text] = useState(start.x0);
  const [intAText, setIntAText] = useState(start.a);
  const [intBText, setIntBText] = useState(start.b);
  const [traceX, setTraceX] = useState<number | null>(null);
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: { angle: angleMode, calc: calcExpr, f: f1, g: f2, h: f3, view: bounds, x0: x0Text, a: intAText, b: intBText },
    defaults: start,
    apply: (found) => {
      const next = valuesFrom(found);
      setAngleMode(next.angle);
      setCalcExpr(next.calc);
      setF1(next.f);
      setF2(next.g);
      setF3(next.h);
      setBounds(next.view);
      setX0Text(next.x0);
      setIntAText(next.a);
      setIntBText(next.b);
    },
  });

  const calcResult = useMemo(() => tryEvaluateMath(calcExpr, { angleMode }), [calcExpr, angleMode]);

  const series = useMemo(() => {
    return [
      { id: "f", expr: f1, color: SERIES_COLORS[0] },
      { id: "g", expr: f2, color: SERIES_COLORS[1] },
      { id: "h", expr: f3, color: SERIES_COLORS[2] },
    ].map((item) => ({
      ...item,
      ...sampleFunction(item.expr, bounds.xMin, bounds.xMax, bounds.yMin, bounds.yMax, angleMode),
    }));
  }, [f1, f2, f3, bounds, angleMode]);

  const x0 = Number(x0Text);
  const intA = Number(intAText);
  const intB = Number(intBText);

  const f1AtX0 = useMemo(() => (Number.isFinite(x0) ? tryEvaluateMath(f1, { vars: { x: x0 }, angleMode }) : null), [f1, x0, angleMode]);
  const derivAtX0 = useMemo(() => (Number.isFinite(x0) ? numericalDerivative(f1, x0, angleMode) : null), [f1, x0, angleMode]);
  const integralVal = useMemo(() => definiteIntegral(f1, intA, intB, angleMode), [f1, intA, intB, angleMode]);
  const roots = useMemo(() => findRoots(f1, bounds.xMin, bounds.xMax, angleMode), [f1, bounds.xMin, bounds.xMax, angleMode]);

  const toSvgX = (x: number) => ((x - bounds.xMin) / (bounds.xMax - bounds.xMin)) * W;
  const toSvgY = (y: number) => H - ((y - bounds.yMin) / (bounds.yMax - bounds.yMin)) * H;

  const shadedAreaPath = useMemo(() => {
    if (!Number.isFinite(intA) || !Number.isFinite(intB) || intA === intB || !f1.trim()) return null;
    const lo = Math.min(intA, intB);
    const hi = Math.max(intA, intB);
    const pts: string[] = [];
    const steps = 80;
    const yZero = toSvgY(0);
    for (let i = 0; i <= steps; i += 1) {
      const x = lo + ((hi - lo) * i) / steps;
      const y = tryEvaluateMath(f1, { vars: { x }, angleMode });
      if (y === null) return null;
      pts.push(`${i === 0 ? "M" : "L"}${toSvgX(x).toFixed(1)},${toSvgY(y).toFixed(1)}`);
    }
    return `${pts.join(" ")} L${toSvgX(hi).toFixed(1)},${yZero.toFixed(1)} L${toSvgX(lo).toFixed(1)},${yZero.toFixed(1)} Z`;
  }, [f1, intA, intB, bounds, angleMode]);

  function zoom(factor: number) {
    setBounds((b) => {
      const cx = (b.xMin + b.xMax) / 2;
      const cy = (b.yMin + b.yMax) / 2;
      const rx = ((b.xMax - b.xMin) / 2) * factor;
      const ry = ((b.yMax - b.yMin) / 2) * factor;
      return { xMin: cx - rx, xMax: cx + rx, yMin: cy - ry, yMax: cy + ry };
    });
  }

  function downloadSvg() {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    saveBlob(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }), "grafica-funcion.svg");
  }

  const traceY = traceX !== null ? tryEvaluateMath(f1, { vars: { x: traceX }, angleMode }) : null;
  const xStep = Math.pow(10, Math.floor(Math.log10((bounds.xMax - bounds.xMin) / 6)));
  const yStep = Math.pow(10, Math.floor(Math.log10((bounds.yMax - bounds.yMin) / 4)));
  const xTicks: number[] = [];
  for (let v = Math.ceil(bounds.xMin / xStep) * xStep; v <= bounds.xMax; v += xStep) {
    if (Math.abs(v) > 1e-9) xTicks.push(Number(v.toFixed(4)));
  }
  const yTicks: number[] = [];
  for (let v = Math.ceil(bounds.yMin / yStep) * yStep; v <= bounds.yMax; v += yStep) {
    if (Math.abs(v) > 1e-9) yTicks.push(Number(v.toFixed(4)));
  }

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
        {/* Quick Scientific Calculator Strip */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-3 py-2">
          <Input
            aria-label={t.calcLabel}
            value={calcExpr}
            onChange={(e) => setCalcExpr(e.target.value)}
            spellCheck={false}
            className="h-8 min-w-48 flex-1 border-0 bg-transparent px-1 font-mono text-sm shadow-none focus-visible:ring-0"
          />
          <span aria-hidden className="text-muted-foreground">=</span>
          <output className="font-mono text-base font-semibold tabular-nums">
            {calcResult !== null ? formatNumber(calcResult, locale, 6) : "—"}
          </output>
          <CopyButton value={calcResult !== null ? String(calcResult) : ""} size="sm" />
        </div>

        {/* Interactive Function Plotter */}
        <div className="grid gap-2">
          <CanvasBar
            title={t.graphHeading}
            meta={
              traceX !== null && traceY !== null
                ? `x = ${formatNumber(traceX, locale, 3)} · f(x) = ${formatNumber(traceY, locale, 4)}`
                : `[${formatNumber(bounds.xMin, locale, 1)}, ${formatNumber(bounds.xMax, locale, 1)}]`
            }
          >
            <SegmentedControl
              aria-label={t.angleLabel}
              value={angleMode}
              onValueChange={setAngleMode}
              options={[
                { value: "rad", label: "RAD" },
                { value: "deg", label: "DEG" },
              ]}
            />
            <Button variant="ghost" size="icon-sm" aria-label={t.zoomOut} onClick={() => zoom(1.4)}>
              <MinusIcon />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={t.zoomIn} onClick={() => zoom(0.7)}>
              <PlusIcon />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={t.resetView} onClick={() => setBounds(start.view)}>
              <RotateCcwIcon />
            </Button>
          </CanvasBar>

          <div className="overflow-hidden rounded-xl border bg-card">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${W} ${H}`}
              role="img"
              aria-label={t.graphHeading}
              className="block h-[min(52dvh,29rem)] w-full cursor-crosshair select-none bg-background"
              onMouseLeave={() => setTraceX(null)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const frac = (e.clientX - rect.left) / rect.width;
                setTraceX(bounds.xMin + frac * (bounds.xMax - bounds.xMin));
              }}
            >
              {/* Grid lines */}
              <g stroke="currentColor" strokeOpacity="0.09" strokeWidth="1">
                {xTicks.map((v) => (
                  <line key={`gx-${v}`} x1={toSvgX(v)} y1={0} x2={toSvgX(v)} y2={H} />
                ))}
                {yTicks.map((v) => (
                  <line key={`gy-${v}`} x1={0} y1={toSvgY(v)} x2={W} y2={toSvgY(v)} />
                ))}
              </g>

              {/* Axes */}
              {bounds.yMin <= 0 && bounds.yMax >= 0 && (
                <line x1={0} y1={toSvgY(0)} x2={W} y2={toSvgY(0)} stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.5" />
              )}
              {bounds.xMin <= 0 && bounds.xMax >= 0 && (
                <line x1={toSvgX(0)} y1={0} x2={toSvgX(0)} y2={H} stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.5" />
              )}

              {/* Axis tick labels */}
              <g fontSize="10.5" fill="currentColor" fillOpacity="0.55">
                {xTicks.map((v) => (
                  <text key={`lx-${v}`} x={toSvgX(v) + 3} y={Math.min(H - 6, Math.max(14, toSvgY(0) + 13))}>
                    {v}
                  </text>
                ))}
                {yTicks.map((v) => (
                  <text key={`ly-${v}`} x={Math.min(W - 28, Math.max(6, toSvgX(0) + 5))} y={toSvgY(v) - 3}>
                    {v}
                  </text>
                ))}
              </g>

              {/* Definite integral shaded area */}
              {shadedAreaPath && <path d={shadedAreaPath} fill="var(--brand)" fillOpacity="0.16" />}

              {/* Function curves */}
              {series.map((s) =>
                s.segments.map((seg, sIdx) => (
                  <path
                    key={`${s.id}-${sIdx}`}
                    d={seg.map((p, i) => `${i === 0 ? "M" : "L"}${toSvgX(p.x).toFixed(1)},${toSvgY(p.y).toFixed(1)}`).join(" ")}
                    fill="none"
                    stroke={s.color}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )),
              )}

              {/* Roots markers on f(x) */}
              {roots.map((r) => (
                <circle key={`root-${r}`} cx={toSvgX(r)} cy={toSvgY(0)} r="4" fill="var(--brand)" stroke="#fff" strokeWidth="1.5" />
              ))}

              {/* Crosshair */}
              {traceX !== null && traceY !== null && (
                <g>
                  <line x1={toSvgX(traceX)} y1={0} x2={toSvgX(traceX)} y2={H} stroke="var(--brand)" strokeOpacity="0.35" strokeDasharray="3 3" />
                  <circle cx={toSvgX(traceX)} cy={toSvgY(traceY)} r="5" fill="var(--brand)" stroke="#fff" strokeWidth="2" />
                </g>
              )}
            </svg>
          </div>
        </div>
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.functionsHeading}>
          {[
            { label: "f(x)", value: f1, set: setF1, color: SERIES_COLORS[0], valid: series[0].valid },
            { label: "g(x)", value: f2, set: setF2, color: SERIES_COLORS[1], valid: series[1].valid },
            { label: "h(x)", value: f3, set: setF3, color: SERIES_COLORS[2], valid: series[2].valid },
          ].map((fn) => (
            <div key={fn.label} className="grid gap-1">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ background: fn.color }} />
                <Label className="font-mono text-xs">{fn.label} =</Label>
                {!fn.valid && <span className="text-xs text-destructive">{t.syntaxError}</span>}
              </div>
              <Input value={fn.value} onChange={(e) => fn.set(e.target.value)} spellCheck={false} className="font-mono text-xs" />
            </div>
          ))}
        </PanelGroup>

        <PanelGroup label={t.calculusHeading}>
          <div className="grid gap-3 text-xs tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-normal text-muted-foreground">{t.pointLabel} (x₀)</Label>
              <Input value={x0Text} onChange={(e) => setX0Text(e.target.value)} className="h-8 w-24 font-mono text-xs" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1">
                <Label className="text-[11px] font-normal text-muted-foreground">∫ a</Label>
                <Input value={intAText} onChange={(e) => setIntAText(e.target.value)} className="h-8 font-mono text-xs" />
              </div>
              <div className="grid gap-1">
                <Label className="text-[11px] font-normal text-muted-foreground">∫ b</Label>
                <Input value={intBText} onChange={(e) => setIntBText(e.target.value)} className="h-8 font-mono text-xs" />
              </div>
            </div>
            <dl className="grid gap-2 border-t pt-3">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted-foreground">f(x₀)</dt>
                <dd className="font-mono font-medium">{f1AtX0 !== null ? formatNumber(f1AtX0, locale, 4) : "—"}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted-foreground">f'(x₀)</dt>
                <dd className="font-mono font-medium">{derivAtX0 !== null ? formatNumber(derivAtX0, locale, 4) : "—"}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted-foreground">{t.integralLabel}</dt>
                <dd className="font-mono font-medium">{integralVal !== null ? formatNumber(integralVal, locale, 5) : "—"}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="shrink-0 text-muted-foreground">{t.rootsLabel}</dt>
                <dd className="truncate text-right font-mono font-medium">
                  {roots.length > 0 ? roots.map((r) => formatNumber(r, locale, 4)).join(", ") : t.noRoots}
                </dd>
              </div>
            </dl>
          </div>
        </PanelGroup>

        <PanelResult>
          <MainButton size="lg" className="w-full" onClick={downloadSvg}>
            <DownloadIcon />
            {t.downloadSvg}
          </MainButton>
          <LinkButton link={link} />
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
