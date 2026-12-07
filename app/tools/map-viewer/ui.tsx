import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { DownloadIcon, FileUpIcon, MinusIcon, PlusIcon, RotateCcwIcon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, CanvasBar, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import { takeAllFiles } from "~/lib/handoff";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  computeMapStats,
  type LngLat,
  type MapFeature,
  mercatorY,
  parseMapText,
  sampleGeoJson,
  toCoordsCsv,
  toGeoJsonString,
  toGpxString,
  toKmlString,
} from "./logic";

const SVG_W = 800;
const SVG_H = 520;
const PAD = 48;

export default function MapViewer({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["map-viewer"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const fileInput = useRef<HTMLInputElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [sourceName, setSourceName] = useState("peru-ruta.geojson");
  const [rawText, setRawText] = useState(sampleGeoJson);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  const openFile = useEffectEvent(async (file: File) => {
    const content = await file.text();
    setSourceName(file.name);
    setRawText(content);
    setSelectedId(null);
    setZoom(1);
  });

  useEffect(() => {
    const [handed] = takeAllFiles();
    if (handed) void openFile(handed);
  }, []);

  const parsed = useMemo(() => {
    try {
      const features = parseMapText(rawText, sourceName);
      return { ok: true as const, features };
    } catch {
      return { ok: false as const, features: [] as MapFeature[] };
    }
  }, [rawText, sourceName]);

  const stats = useMemo(() => computeMapStats(parsed.features), [parsed.features]);
  const selected = parsed.features.find((f) => f.id === selectedId) ?? parsed.features[0] ?? null;

  const project = useMemo(() => {
    const { minLon, maxLon, minLat, maxLat } = stats.bounds;
    const minY = mercatorY(minLat);
    const maxY = mercatorY(maxLat);
    const spanX = Math.max(0.002, maxLon - minLon);
    const spanY = Math.max(0.002, maxY - minY);
    const innerW = SVG_W - PAD * 2;
    const innerH = SVG_H - PAD * 2;
    const baseScale = Math.min(innerW / spanX, innerH / spanY) * zoom;
    const cx = (minLon + maxLon) / 2;
    const cy = (minY + maxY) / 2;
    return ([lon, lat]: LngLat): [number, number] => [
      SVG_W / 2 + (lon - cx) * baseScale,
      SVG_H / 2 - (mercatorY(lat) - cy) * baseScale,
    ];
  }, [stats.bounds, zoom]);

  function downloadSvg() {
    const svg = svgRef.current;
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    saveBlob(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }), "mapa.svg");
  }

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-3">
        <CanvasBar
          title={sourceName}
          meta={`${stats.features} ${t.elements} · ${formatNumber(stats.distanceKm, locale, 1)} km${stats.areaKm2 > 0 ? ` · ${formatNumber(stats.areaKm2, locale, 1)} km²` : ""}`}
        >
          <input
            ref={fileInput}
            type="file"
            accept=".geojson,.json,.gpx,.kml,application/geo+json,application/json,application/xml,text/xml"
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
          <Button variant="ghost" size="icon-sm" aria-label={t.zoomIn} onClick={() => setZoom((z) => Math.min(12, Number((z * 1.35).toFixed(2))))}>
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
            viewBox={`0 0 ${SVG_W} ${SVG_H}`}
            role="img"
            aria-label={texts.name}
            className="block h-[min(56dvh,32rem)] w-full bg-[oklch(0.97_0.008_220)] dark:bg-[oklch(0.21_0.01_240)]"
          >
            {/* Coordinate graticule */}
            <g stroke="currentColor" strokeOpacity="0.1" strokeWidth="1">
              {[0.2, 0.4, 0.6, 0.8].map((tPos) => (
                <g key={tPos}>
                  <line x1={SVG_W * tPos} y1={0} x2={SVG_W * tPos} y2={SVG_H} />
                  <line x1={0} y1={SVG_H * tPos} x2={SVG_W} y2={SVG_H * tPos} />
                </g>
              ))}
            </g>

            {/* Polygons */}
            {parsed.features.map((f) => {
              if (f.geometry.type !== "Polygon") return null;
              const isSelected = selected?.id === f.id;
              const pathD = f.geometry.coordinates
                .map((ring) =>
                  ring
                    .map((c, i) => {
                      const [x, y] = project(c);
                      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(" ") + " Z",
                )
                .join(" ");
              return (
                <path
                  key={f.id}
                  d={pathD}
                  fill="var(--chart-3)"
                  fillOpacity={isSelected ? 0.35 : 0.2}
                  stroke="var(--chart-3)"
                  strokeWidth={isSelected ? 2.8 : 1.8}
                  className="cursor-pointer transition-opacity"
                  onClick={() => setSelectedId(f.id)}
                />
              );
            })}

            {/* Lines */}
            {parsed.features.map((f) => {
              if (f.geometry.type !== "LineString") return null;
              const isSelected = selected?.id === f.id;
              const d = f.geometry.coordinates
                .map((c, i) => {
                  const [x, y] = project(c);
                  return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(" ");
              return (
                <path
                  key={f.id}
                  d={d}
                  fill="none"
                  stroke="var(--chart-1)"
                  strokeWidth={isSelected ? 4 : 2.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="cursor-pointer"
                  onClick={() => setSelectedId(f.id)}
                />
              );
            })}

            {/* Points */}
            {parsed.features.map((f) => {
              if (f.geometry.type !== "Point") return null;
              const [x, y] = project(f.geometry.coordinates);
              const isSelected = selected?.id === f.id;
              return (
                <g key={f.id} className="cursor-pointer" onClick={() => setSelectedId(f.id)}>
                  <circle cx={x} cy={y} r={isSelected ? 8 : 6} fill="var(--brand)" stroke="#ffffff" strokeWidth="2.2" />
                  <text
                    x={x + 10}
                    y={y + 4}
                    fontSize="12"
                    fontWeight="600"
                    fill="currentColor"
                    className="select-none"
                  >
                    {f.name}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t bg-background/90 px-3 py-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">
            <span>
              Lat {stats.bounds.minLat.toFixed(3)}° → {stats.bounds.maxLat.toFixed(3)}° · Lon {stats.bounds.minLon.toFixed(3)}° → {stats.bounds.maxLon.toFixed(3)}°
            </span>
            <span>{Math.round(zoom * 100)}%</span>
          </div>
        </div>

        <Textarea
          aria-label={t.sourceLabel}
          rows={6}
          spellCheck={false}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          className="font-mono text-xs leading-relaxed"
        />
      </Canvas>

      <Panel aria-label={texts.name}>
        <PanelGroup label={t.metricsLabel}>
          <dl className="grid grid-cols-2 gap-2 text-xs tabular-nums">
            <div className="rounded-lg border bg-background p-2">
              <dt className="text-muted-foreground">{t.distance}</dt>
              <dd className="mt-0.5 text-sm font-semibold">{formatNumber(stats.distanceKm, locale, 2)} km</dd>
            </div>
            <div className="rounded-lg border bg-background p-2">
              <dt className="text-muted-foreground">{t.area}</dt>
              <dd className="mt-0.5 text-sm font-semibold">{formatNumber(stats.areaKm2, locale, 2)} km²</dd>
            </div>
          </dl>
          {!parsed.ok && <p className="text-xs text-destructive">{t.parseError}</p>}
        </PanelGroup>

        {selected && (
          <PanelGroup label={t.inspectorLabel}>
            <p className="text-sm font-medium">{selected.name}</p>
            <p className="text-xs text-muted-foreground">{selected.geometry.type}</p>
            {Object.keys(selected.properties).length > 0 && (
              <dl className="grid gap-1 text-xs">
                {Object.entries(selected.properties).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2 border-b pb-1 last:border-b-0">
                    <dt className="text-muted-foreground">{k}</dt>
                    <dd className="truncate font-mono">{String(v)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </PanelGroup>
        )}

        <PanelResult>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={parsed.features.length === 0}
              onClick={() => saveBlob(new Blob([toGeoJsonString(parsed.features)], { type: "application/geo+json" }), "mapa.geojson")}
            >
              <DownloadIcon />
              GeoJSON
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={parsed.features.length === 0}
              onClick={() => saveBlob(new Blob([toGpxString(parsed.features)], { type: "application/gpx+xml" }), "ruta.gpx")}
            >
              <DownloadIcon />
              GPX
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={parsed.features.length === 0}
              onClick={() => saveBlob(new Blob([toKmlString(parsed.features)], { type: "application/vnd.google-earth.kml+xml" }), "mapa.kml")}
            >
              <DownloadIcon />
              KML
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={parsed.features.length === 0}
              onClick={() => saveBlob(new Blob([`\uFEFF${toCoordsCsv(parsed.features)}`], { type: "text/csv;charset=utf-8" }), "coordenadas.csv")}
            >
              <DownloadIcon />
              CSV
            </Button>
          </div>
          <MainButton size="lg" className="w-full" disabled={parsed.features.length === 0} onClick={downloadSvg}>
            <DownloadIcon />
            {t.downloadSvg}
          </MainButton>
        </PanelResult>
      </Panel>
    </Workspace>
  );
}
