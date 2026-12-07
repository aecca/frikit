import { describe, expect, it } from "vitest";
import { buildShapes, drawLayers, filePalette, fitView, hitTest, mapHeight, screenPalette, svgDocument } from "./draw";
import { type MapFeature, measureFeature, parseMap, sampleGeoJson, summarize } from "./logic";

const degrees = (value: number, digits: number) => `${value.toFixed(digits)}°`;

function read(source: string): MapFeature[] {
  const parsed = parseMap(source);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problem));
  return parsed.features;
}

function setup(features: MapFeature[]) {
  const shapes = buildShapes(features);
  const view = fitView(summarize(features, features.map(measureFeature)).bounds, 1);
  return { shapes, view };
}

function screen(view: ReturnType<typeof fitView>, lon: number, lat: number) {
  const y = (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
  return [view.width / 2 + (lon - view.x) * view.scale, view.height / 2 - (y - view.y) * view.scale];
}

describe("map-viewer drawing", () => {
  it("writes a standalone SVG with every layer in real colors", () => {
    const features = read(sampleGeoJson);
    const { shapes, view } = setup(features);
    const svg = svgDocument(drawLayers(features, shapes, view, filePalette, null, degrees).svg, "peru & ruta.geojson");
    expect(svg).not.toContain("var(");
    expect(svg).not.toContain("currentColor");
    expect(svg).toContain('<title>peru &amp; ruta.geojson</title>');
    expect(svg).toContain('stroke="#257de0"');
    expect(svg).toContain('fill="#00b894"');
    expect(svg.match(/<circle /g)).toHaveLength(3);
    expect(svg).toContain(">Lima</text>");
    expect(svg).toContain(">Nazca</text>");
    expect(svg).toMatch(/<text x="[\d.]+" y="12" text-anchor="middle">-76°<\/text>/);
  });

  it("keeps screen colors tied to the theme", () => {
    const features = read(sampleGeoJson);
    const { shapes, view } = setup(features);
    const layers = drawLayers(features, shapes, view, screenPalette, 1, degrees);
    expect(layers.svg).toContain('stroke="var(--chart-1)"');
    expect(layers.svg).toContain('fill-opacity="0.35"');
  });

  it("finds the feature under the pointer", () => {
    const features = read(sampleGeoJson);
    const { shapes, view } = setup(features);
    const [limaX, limaY] = screen(view, -77.0428, -12.0464);
    expect(hitTest(shapes, view, limaX + 3, limaY - 3)).toBe(2);
    const [roadX, roadY] = screen(view, (-76.386 + -76.2508) / 2, (-13.076 + -13.8357) / 2);
    expect(hitTest(shapes, view, roadX, roadY)).toBe(0);
    const [parkX, parkY] = screen(view, -76.4, -14.05);
    expect(hitTest(shapes, view, parkX, parkY)).toBe(1);
    expect(hitTest(shapes, view, 5, mapHeight - 5)).toBeNull();
  });

  it("fits a narrow phone frame and keeps labels inside it", () => {
    const features = read(sampleGeoJson);
    const shapes = buildShapes(features);
    const bounds = summarize(features, features.map(measureFeature)).bounds;
    const view = fitView(bounds, 1, 340, 455);
    expect(view.width).toBe(340);
    expect(view.height).toBe(455);
    const [nazcaX, nazcaY] = screen(view, -74.9389, -14.835);
    expect(nazcaX).toBeLessThan(340);
    expect(nazcaY).toBeLessThan(455);
    expect(hitTest(shapes, view, nazcaX, nazcaY)).toBe(4);
    const svg = drawLayers(features, shapes, view, screenPalette, null, degrees).svg;
    const xs = [...svg.matchAll(/<text x="([\d.]+)"/g)].map((match) => Number(match[1]));
    expect(xs.length).toBeGreaterThan(0);
    expect(Math.max(...xs)).toBeLessThan(340);
    expect(svgDocument(svg, "mapa", view.width, view.height)).toContain('viewBox="0 0 340 455"');
  });

  it("draws 300,000 points without crashing and says it simplified", () => {
    const coordinates = Array.from({ length: 300_000 }, (_, index) => [
      Number((-77 + index * 0.00001).toFixed(6)),
      Number((-12 + index * 0.000004 + Math.sin(index / 400) * 0.002).toFixed(6)),
    ]);
    const source = JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: { name: "Larga" }, geometry: { type: "LineString", coordinates } }] });
    const features = read(source);
    const measure = measureFeature(features[0]);
    expect(measure.positions).toBe(300_000);
    expect(measure.lengthM).toBeGreaterThan(1000);
    const { shapes, view } = setup(features);
    const layers = drawLayers(features, shapes, view, screenPalette, 0, degrees);
    expect(layers.total).toBe(300_000);
    expect(layers.drawn).toBeLessThan(layers.total / 4);
    expect(layers.svg.length).toBeLessThan(2_000_000);
  });

  it("draws many points as one path and skips crowded labels", () => {
    const points = Array.from({ length: 1000 }, (_, index) => ({
      type: "Feature",
      properties: { name: `P${index}` },
      geometry: { type: "Point", coordinates: [index / 100, (index % 37) / 10] },
    }));
    const features = read(JSON.stringify({ type: "FeatureCollection", features: points }));
    const { shapes, view } = setup(features);
    const layers = drawLayers(features, shapes, view, filePalette, null, degrees);
    expect(layers.svg).not.toContain("<circle");
    expect(layers.svg).not.toContain(">P1</text>");
    expect(layers.drawn).toBe(1000);
  });
});
