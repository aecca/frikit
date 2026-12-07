import { type MouseEvent, useCallback, useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, DownloadIcon, FileUpIcon, MinusIcon, PlusIcon, RotateCcwIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { decodeBytes } from "~/lib/csv";
import { saveBlob } from "~/lib/download";
import { baseName, formatBytes } from "~/lib/files";
import { takeAllFiles } from "~/lib/handoff";
import { describeJsonError, type JsonProblemTexts } from "~/lib/json-problems";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { buildShapes, drawLayers, filePalette, fitView, hitTest, mapHeight, mapWidth, screenPalette, svgDocument } from "./draw";
import {
  type MapFeature,
  type MapProblem,
  measureFeature,
  parseMap,
  sampleGeoJson,
  summarize,
  toCoordsCsv,
  toGeoJsonString,
  toGpxString,
  toKmlString,
} from "./logic";

type Texts = Messages["tools"]["map-viewer"]["ui"];

const noFeatures: MapFeature[] = [];

const editableLimit = 500_000;

const previewLength = 20_000;

function formatLength(meters: number, locale: string) {
  return meters < 1000 ? `${formatNumber(meters, locale, 0)} m` : `${formatNumber(meters / 1000, locale, 2)} km`;
}

function formatArea(squareMeters: number, locale: string) {
  if (squareMeters < 1_000_000) return `${formatNumber(squareMeters, locale, 0)} m²`;
  return `${formatNumber(squareMeters / 1_000_000, locale, squareMeters >= 1e9 ? 1 : 2)} km²`;
}

function describeProblem(problem: MapProblem, t: Texts, jsonProblems: JsonProblemTexts, locale: string) {
  switch (problem.kind) {
    case "json":
      return t.problems.json(describeJsonError(jsonProblems, problem.error));
    case "geometry":
      return t.problems.geometry(problem.feature);
    case "coordinate":
      return t.problems.coordinate(problem.feature);
    case "latitude":
      return t.problems.latitude(problem.feature, formatNumber(problem.value, locale, 6));
    case "longitude":
      return t.problems.longitude(problem.feature, formatNumber(problem.value, locale, 6));
    default:
      return t.problems[problem.kind];
  }
}

function propertyText(value: unknown) {
  if (value === null) return "null";
  if (typeof value === "object") {
    const text = JSON.stringify(value);
    return text.length > 120 ? `${text.slice(0, 117)}…` : text;
  }
  return String(value);
}

export default function MapViewer({ lang }: { lang: Lang }) {
  const messages = useMessages();
  const texts = messages.tools["map-viewer"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const fileInput = useRef<HTMLInputElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [sourceName, setSourceName] = useState("peru-ruta.geojson");
  const [rawText, setRawText] = useState(sampleGeoJson);
  const [readProblem, setReadProblem] = useState<string | null>(null);
  const [selection, setSelection] = useState<{ features: MapFeature[]; index: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [frame, setFrame] = useState({ width: mapWidth, height: mapHeight });
  const deferredText = useDeferredValue(rawText);

  const openFile = useEffectEvent(async (file: File) => {
    let text: string;
    try {
      text = decodeBytes(new Uint8Array(await file.arrayBuffer()));
    } catch {
      setReadProblem(t.problems.unreadable);
      return;
    }
    setReadProblem(null);
    setSourceName(file.name);
    setRawText(text);
    setSelection(null);
    setZoom(1);
  });

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (handed) void openFile(handed);
  }, []);

  useEffect(() => {
    const element = svgRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      const height = Math.round(entry.contentRect.height);
      if (width > 0 && height > 0) setFrame((current) => (current.width === width && current.height === height ? current : { width, height }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const parsed = useMemo(() => parseMap(deferredText), [deferredText]);
  const features = parsed.ok ? parsed.features : noFeatures;
  const measures = useMemo(() => features.map(measureFeature), [features]);
  const summary = useMemo(() => summarize(features, measures), [features, measures]);
  const shapes = useMemo(() => buildShapes(features), [features]);
  const view = useMemo(() => fitView(summary.bounds, zoom, frame.width, frame.height), [summary.bounds, zoom, frame]);
  const selected = selection && selection.features === features ? selection.index : features.length > 0 ? 0 : null;
  const formatDegrees = useCallback((value: number, digits: number) => `${formatNumber(Number(value.toFixed(digits)) || 0, locale, digits)}°`, [locale]);
  const layers = useMemo(() => drawLayers(features, shapes, view, screenPalette, selected, formatDegrees), [features, shapes, view, selected, formatDegrees]);

  const problem = readProblem ?? (parsed.ok ? null : describeProblem(parsed.problem, t, messages.jsonProblems, locale));
  const stem = baseName(sourceName) || "mapa";
  const large = rawText.length > editableLimit;
  const largeSize = useMemo(() => (large ? new Blob([rawText]).size : 0), [large, rawText]);
  const feature = selected === null ? null : features[selected];
  const measure = selected === null ? null : measures[selected];

  function pick(event: MouseEvent<SVGSVGElement>) {
    const matrix = svgRef.current?.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const hit = hitTest(shapes, view, point.x, point.y);
    if (hit !== null) setSelection({ features, index: hit });
  }

  function step(delta: number) {
    if (selected === null || features.length === 0) return;
    setSelection({ features, index: (selected + delta + features.length) % features.length });
  }

  function save(content: string, type: string, extension: string) {
    saveBlob(new Blob([content], { type }), `${stem}.${extension}`);
  }

  function downloadSvg() {
    const exported = drawLayers(features, shapes, fitView(summary.bounds, zoom), filePalette, null, formatDegrees);
    save(svgDocument(exported.svg, sourceName), "image/svg+xml;charset=utf-8", "svg");
  }

  const meta = problem ? (
    <span role="alert" className="text-destructive">
      {problem}
    </span>
  ) : (
    [t.elementsCount(features.length), summary.lengthM > 0 && formatLength(summary.lengthM, locale), summary.areaM2 > 0 && formatArea(summary.areaM2, locale)]
      .filter(Boolean)
      .join(" · ")
  );

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-3">
        <CanvasBar title={sourceName} meta={meta}>
          <input
            ref={fileInput}
            type="file"
            accept=".geojson,.json,.gpx,.kml,application/geo+json,application/json,application/gpx+xml,application/vnd.google-earth.kml+xml,application/xml,text/xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void openFile(f);
            }}
          />
          <Button variant="ghost" size="icon-sm" aria-label={t.zoomOut} onClick={() => setZoom((z) => Math.max(0.5, Number((z / 1.35).toFixed(2))))}>
            <MinusIcon />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={t.zoomIn} onClick={() => setZoom((z) => Math.min(40, Number((z * 1.35).toFixed(2))))}>
            <PlusIcon />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label={t.resetZoom} onClick={() => setZoom(1)}>
            <RotateCcwIcon />
          </Button>
          <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
            <FileUpIcon />
            {t.openFile}
          </Button>
        </CanvasBar>

        <div className="relative overflow-hidden rounded-xl border bg-card">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${frame.width} ${frame.height}`}
            role="img"
            aria-label={texts.name}
            onClick={pick}
            className="block h-[min(56dvh,32rem)] w-full bg-[oklch(0.97_0.008_220)] font-sans text-foreground dark:bg-[oklch(0.21_0.01_240)]"
          >
            <g dangerouslySetInnerHTML={{ __html: layers.svg }} />
          </svg>
          {problem && !parsed.ok && (
            <p className="absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-lg border bg-card px-4 py-3 text-center text-sm text-pretty text-destructive">
              {problem}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-background/90 px-3 py-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">
            <span>
              {summary.bounds
                ? `Lat ${formatDegrees(summary.bounds.minLat, 4)} → ${formatDegrees(summary.bounds.maxLat, 4)} · Lon ${formatDegrees(summary.bounds.minLon, 4)} → ${formatDegrees(summary.bounds.maxLon, 4)}`
                : "—"}
            </span>
            <span>{Math.round(zoom * 100)}%</span>
          </div>
        </div>
        {layers.total > 20_000 && layers.drawn < layers.total && (
          <p className="text-xs text-pretty text-muted-foreground">
            {t.simplified(formatNumber(layers.drawn, locale, 0), formatNumber(layers.total, locale, 0))}
          </p>
        )}

        {large ? (
          <div className="grid gap-1.5">
            <p className="text-xs text-pretty text-muted-foreground">{t.largeSource(formatBytes(largeSize, locale))}</p>
            <Textarea
              aria-label={t.sourceLabel}
              rows={6}
              readOnly
              spellCheck={false}
              value={`${rawText.slice(0, previewLength)}…`}
              className="font-mono text-xs leading-relaxed"
            />
          </div>
        ) : (
          <Textarea
            aria-label={t.sourceLabel}
            aria-invalid={problem ? true : undefined}
            rows={6}
            spellCheck={false}
            value={rawText}
            onChange={(e) => {
              setReadProblem(null);
              setRawText(e.target.value);
            }}
            className="font-mono text-xs leading-relaxed"
          />
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.metricsLabel}>
          <dl className="grid grid-cols-2 gap-2 text-xs tabular-nums">
            <div className="rounded-lg border bg-background p-2">
              <dt className="text-muted-foreground">{t.distance}</dt>
              <dd className="mt-0.5 text-sm font-semibold">{summary.lengthM > 0 ? formatLength(summary.lengthM, locale) : "—"}</dd>
            </div>
            <div className="rounded-lg border bg-background p-2">
              <dt className="text-muted-foreground">{t.area}</dt>
              <dd className="mt-0.5 text-sm font-semibold">{summary.areaM2 > 0 ? formatArea(summary.areaM2, locale) : "—"}</dd>
            </div>
          </dl>
          <p className="text-xs text-pretty text-muted-foreground">{t.geodesic}</p>
        </PanelGroup>

        {feature && measure && selected !== null && (
          <PanelGroup label={t.inspectorLabel}>
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{feature.name ?? t.untitled(selected + 1)}</p>
                <p className="text-xs text-muted-foreground">
                  {feature.geometry ? t.types[feature.geometry.type] : t.types.none}
                  {measure.positions > 0 && ` · ${t.vertices(measure.positions, formatNumber(measure.positions, locale, 0))}`}
                </p>
              </div>
              {features.length > 1 && (
                <>
                  <Button variant="ghost" size="icon-xs" aria-label={t.previous} onClick={() => step(-1)}>
                    <ChevronLeftIcon />
                  </Button>
                  <span className="text-xs text-muted-foreground tabular-nums">{t.position(selected + 1, features.length)}</span>
                  <Button variant="ghost" size="icon-xs" aria-label={t.next} onClick={() => step(1)}>
                    <ChevronRightIcon />
                  </Button>
                </>
              )}
            </div>
            {(measure.segments.length > 0 || measure.areaM2 > 0) && (
              <dl className="grid gap-1 text-xs tabular-nums">
                {measure.segments.length > 1 &&
                  measure.segments.map((length, index) => (
                    <div key={index} className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">{t.segment(index + 1)}</dt>
                      <dd className="font-mono">{formatLength(length, locale)}</dd>
                    </div>
                  ))}
                {measure.segments.length > 0 && (
                  <div className="flex justify-between gap-2 font-medium">
                    <dt>{measure.segments.length > 1 ? t.total : t.lengthLabel}</dt>
                    <dd className="font-mono">{formatLength(measure.lengthM, locale)}</dd>
                  </div>
                )}
                {measure.areaM2 > 0 && (
                  <div className="flex justify-between gap-2 font-medium">
                    <dt>{t.areaLabel}</dt>
                    <dd className="font-mono">{formatArea(measure.areaM2, locale)}</dd>
                  </div>
                )}
                {measure.holes > 0 && <p className="text-muted-foreground">{t.holes(measure.holes)}</p>}
              </dl>
            )}
            {feature.properties && Object.keys(feature.properties).length > 0 && (
              <dl className="grid gap-1 text-xs">
                {Object.entries(feature.properties).map(([key, value]) => (
                  <div key={key} className="flex justify-between gap-2 border-b pb-1 last:border-b-0">
                    <dt className="shrink-0 text-muted-foreground">{key}</dt>
                    <dd className="min-w-0 truncate font-mono" title={propertyText(value)}>
                      {propertyText(value)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </PanelGroup>
        )}

        <PanelResult>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" disabled={features.length === 0} onClick={() => save(toGeoJsonString(features), "application/geo+json", "geojson")}>
              <DownloadIcon />
              GeoJSON
            </Button>
            <Button variant="outline" size="sm" disabled={features.length === 0} onClick={() => save(toGpxString(features), "application/gpx+xml", "gpx")}>
              <DownloadIcon />
              GPX
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={features.length === 0}
              onClick={() => save(toKmlString(features), "application/vnd.google-earth.kml+xml", "kml")}
            >
              <DownloadIcon />
              KML
            </Button>
            <Button variant="outline" size="sm" disabled={features.length === 0} onClick={() => save(`﻿${toCoordsCsv(features)}`, "text/csv;charset=utf-8", "csv")}>
              <DownloadIcon />
              CSV
            </Button>
          </div>
          <MainButton size="lg" className="w-full" disabled={features.length === 0} onClick={downloadSvg}>
            <DownloadIcon />
            {t.downloadSvg}
          </MainButton>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
