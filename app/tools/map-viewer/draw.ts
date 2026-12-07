import { type Bounds, forEachLine, forEachPoint, forEachPolygon, type MapFeature, type Position } from "./logic";

export const mapWidth = 800;
export const mapHeight = 520;
const maxMercator = 85.05112878;

export type View = { scale: number; x: number; y: number; width: number; height: number };

export type Palette = { background: string; grid: string; label: string; polygon: string; line: string; point: string; halo: string; text: string };

export type Shape = { feature: number; kind: "point" | "line" | "polygon"; parts: Float64Array[] };

export type Layers = { svg: string; drawn: number; total: number };

export const screenPalette: Palette = {
  background: "none",
  grid: "currentColor",
  label: "currentColor",
  polygon: "var(--chart-3)",
  line: "var(--chart-1)",
  point: "var(--brand)",
  halo: "var(--card)",
  text: "currentColor",
};

export const filePalette: Palette = {
  background: "#f0f6f9",
  grid: "#1d1a18",
  label: "#66625e",
  polygon: "#00b894",
  line: "#257de0",
  point: "#ed5f18",
  halo: "#ffffff",
  text: "#1d1a18",
};

function mercator(lat: number) {
  const clamped = Math.max(-maxMercator, Math.min(maxMercator, lat));
  return (Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360)) * 180) / Math.PI;
}

function inverseMercator(y: number) {
  return (Math.atan(Math.sinh((y * Math.PI) / 180)) * 180) / Math.PI;
}

export function fitView(bounds: Bounds | null, zoom: number, width = mapWidth, height = mapHeight): View {
  const pad = Math.min(48, Math.round(Math.min(width, height) / 8));
  if (!bounds) return { scale: ((width - 2 * pad) / 360) * zoom, x: 0, y: 0, width, height };
  const top = mercator(bounds.maxLat);
  const bottom = mercator(bounds.minLat);
  const spanX = Math.max(bounds.maxLon - bounds.minLon, 0.005);
  const spanY = Math.max(top - bottom, 0.005);
  const scale = Math.min((width - 2 * pad) / spanX, (height - 2 * pad) / spanY);
  return { scale: scale * zoom, x: (bounds.minLon + bounds.maxLon) / 2, y: (top + bottom) / 2, width, height };
}

function toWorld(positions: Position[]) {
  const out = new Float64Array(positions.length * 2);
  for (let index = 0; index < positions.length; index += 1) {
    out[index * 2] = positions[index][0];
    out[index * 2 + 1] = mercator(positions[index][1]);
  }
  return out;
}

export function buildShapes(features: MapFeature[]) {
  const shapes: Shape[] = [];
  features.forEach((feature, index) => {
    if (!feature.geometry) return;
    const points: Position[] = [];
    forEachPoint(feature.geometry, (position) => points.push(position));
    if (points.length > 0) shapes.push({ feature: index, kind: "point", parts: [toWorld(points)] });
    const lines: Float64Array[] = [];
    forEachLine(feature.geometry, (line) => lines.push(toWorld(line)));
    if (lines.length > 0) shapes.push({ feature: index, kind: "line", parts: lines });
    const rings: Float64Array[] = [];
    forEachPolygon(feature.geometry, (polygon) => {
      for (const ring of polygon) rings.push(toWorld(ring));
    });
    if (rings.length > 0) shapes.push({ feature: index, kind: "polygon", parts: rings });
  });
  return shapes;
}

function screenX(view: View, x: number) {
  return view.width / 2 + (x - view.x) * view.scale;
}

function screenY(view: View, y: number) {
  return view.height / 2 - (y - view.y) * view.scale;
}

function trace(parts: Float64Array[], view: View, close: boolean) {
  let d = "";
  let kept = 0;
  let total = 0;
  for (const part of parts) {
    const count = part.length / 2;
    total += count;
    let lastX = 0;
    let lastY = 0;
    for (let index = 0; index < count; index += 1) {
      const x = screenX(view, part[index * 2]);
      const y = screenY(view, part[index * 2 + 1]);
      if (index > 0 && index < count - 1 && Math.abs(x - lastX) + Math.abs(y - lastY) < 0.75) continue;
      d += `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
      lastX = x;
      lastY = y;
      kept += 1;
    }
    if (close && count > 0) d += "Z";
  }
  return { d, kept, total };
}

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function niceStep(raw: number) {
  const power = 10 ** Math.floor(Math.log10(raw));
  for (const factor of [1, 2, 5, 10]) if (factor * power >= raw) return factor * power;
  return 10 * power;
}

function graticule(view: View, palette: Palette, format: (value: number, digits: number) => string) {
  const halfWidth = view.width / 2 / view.scale;
  const halfHeight = view.height / 2 / view.scale;
  const west = Math.max(view.x - halfWidth, -180);
  const east = Math.min(view.x + halfWidth, 180);
  const south = inverseMercator(Math.max(view.y - halfHeight, -180));
  const north = inverseMercator(Math.min(view.y + halfHeight, 180));
  const step = niceStep(120 / view.scale);
  const digits = Math.max(0, -Math.floor(Math.log10(step)));
  const lines: string[] = [];
  const labels: string[] = [];
  for (let lon = Math.ceil(west / step) * step; lon <= east; lon += step) {
    const x = screenX(view, lon);
    lines.push(`M${x.toFixed(1)} 0V${view.height}`);
    if (x > 40 && x < view.width - 20) labels.push(`<text x="${x.toFixed(1)}" y="12" text-anchor="middle">${escapeXml(format(lon, digits))}</text>`);
  }
  for (let lat = Math.ceil(south / step) * step; lat <= north; lat += step) {
    if (Math.abs(lat) > maxMercator) continue;
    const y = screenY(view, mercator(lat));
    lines.push(`M0 ${y.toFixed(1)}H${view.width}`);
    if (y > 28) labels.push(`<text x="4" y="${(y - 3).toFixed(1)}">${escapeXml(format(lat, digits))}</text>`);
  }
  return `<path d="${lines.join("")}" fill="none" stroke="${palette.grid}" stroke-opacity="0.1" stroke-width="1"/><g font-size="10" fill="${palette.label}" fill-opacity="0.8">${labels.join("")}</g>`;
}

export function drawLayers(
  features: MapFeature[],
  shapes: Shape[],
  view: View,
  palette: Palette,
  selected: number | null,
  format: (value: number, digits: number) => string,
): Layers {
  const out: string[] = shapes.length > 0 ? [graticule(view, palette, format)] : [];
  let drawn = 0;
  let total = 0;
  const polygonStyle = `fill="${palette.polygon}" fill-opacity="0.2" fill-rule="evenodd" stroke="${palette.polygon}" stroke-width="1.8" stroke-linejoin="round"`;
  const lineStyle = `fill="none" stroke="${palette.line}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"`;
  const polygons = shapes.filter((shape) => shape.kind === "polygon");
  const lines = shapes.filter((shape) => shape.kind === "line");
  const points = shapes.filter((shape) => shape.kind === "point");
  const layer = (group: Shape[], close: boolean, style: string) => {
    const batches = group.length > 1500 ? [group.flatMap((shape) => shape.parts)] : group.map((shape) => shape.parts);
    for (const parts of batches) {
      const path = trace(parts, view, close);
      drawn += path.kept;
      total += path.total;
      if (path.d) out.push(`<path d="${path.d}" ${style}/>`);
    }
  };
  layer(polygons, true, polygonStyle);
  layer(lines, false, lineStyle);
  const pointCount = points.reduce((sum, shape) => sum + shape.parts[0].length / 2, 0);
  drawn += pointCount;
  total += pointCount;
  if (pointCount <= 400) {
    for (const shape of points) {
      const part = shape.parts[0];
      for (let index = 0; index < part.length; index += 2) {
        out.push(
          `<circle cx="${screenX(view, part[index]).toFixed(1)}" cy="${screenY(view, part[index + 1]).toFixed(1)}" r="6" fill="${palette.point}" stroke="${palette.halo}" stroke-width="2.2"/>`,
        );
      }
    }
  } else {
    let d = "";
    for (const shape of points) {
      const part = shape.parts[0];
      for (let index = 0; index < part.length; index += 2) d += `M${screenX(view, part[index]).toFixed(1)} ${screenY(view, part[index + 1]).toFixed(1)}h0`;
    }
    out.push(`<path d="${d}" stroke="${palette.point}" stroke-width="5" stroke-linecap="round"/>`);
  }
  const named = points.filter((shape) => features[shape.feature].name && features[shape.feature].geometry?.type === "Point");
  if (named.length > 0 && named.length <= 300) {
    const labels = named.map((shape) => {
      const x = screenX(view, shape.parts[0][0]) + 10;
      const y = screenY(view, shape.parts[0][1]) + 4;
      return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${escapeXml(features[shape.feature].name ?? "")}</text>`;
    });
    out.push(
      `<g font-size="12" font-weight="600" fill="${palette.text}" stroke="${palette.halo}" stroke-width="3" stroke-linejoin="round" paint-order="stroke">${labels.join("")}</g>`,
    );
  }
  if (selected !== null) {
    for (const shape of shapes) {
      if (shape.feature !== selected) continue;
      if (shape.kind === "point") {
        const part = shape.parts[0];
        for (let index = 0; index < part.length; index += 2) {
          out.push(
            `<circle cx="${screenX(view, part[index]).toFixed(1)}" cy="${screenY(view, part[index + 1]).toFixed(1)}" r="8.5" fill="${palette.point}" stroke="${palette.text}" stroke-width="2"/>`,
          );
        }
      } else {
        const path = trace(shape.parts, view, shape.kind === "polygon");
        const style =
          shape.kind === "polygon"
            ? `fill="${palette.polygon}" fill-opacity="0.35" fill-rule="evenodd" stroke="${palette.polygon}" stroke-width="3.2" stroke-linejoin="round"`
            : `fill="none" stroke="${palette.line}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"`;
        out.push(`<path d="${path.d}" ${style}/>`);
      }
    }
  }
  return { svg: out.join(""), drawn, total };
}

export function svgDocument(layers: string, title: string, width = mapWidth, height = mapHeight) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif">
<title>${escapeXml(title)}</title>
<rect width="${width}" height="${height}" fill="${filePalette.background}"/>
${layers}
</svg>
`;
}

function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / length));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function insideRings(parts: Float64Array[], x: number, y: number) {
  let inside = false;
  for (const ring of parts) {
    const count = ring.length / 2;
    for (let index = 0, previous = count - 1; index < count; previous = index, index += 1) {
      const xi = ring[index * 2];
      const yi = ring[index * 2 + 1];
      const xj = ring[previous * 2];
      const yj = ring[previous * 2 + 1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

export function hitTest(shapes: Shape[], view: View, px: number, py: number) {
  const x = view.x + (px - view.width / 2) / view.scale;
  const y = view.y - (py - view.height / 2) / view.scale;
  let best: number | null = null;
  let nearest = 10;
  for (const shape of shapes) {
    if (shape.kind !== "point") continue;
    const part = shape.parts[0];
    for (let index = 0; index < part.length; index += 2) {
      const distance = Math.hypot(part[index] - x, part[index + 1] - y) * view.scale;
      if (distance < nearest) {
        nearest = distance;
        best = shape.feature;
      }
    }
  }
  if (best !== null) return best;
  nearest = 8;
  for (const shape of shapes) {
    if (shape.kind === "point") continue;
    for (const part of shape.parts) {
      const count = part.length / 2;
      const closed = shape.kind === "polygon";
      for (let index = closed ? 0 : 1; index < count; index += 1) {
        const previous = index === 0 ? count - 1 : index - 1;
        const distance = segmentDistance(x, y, part[previous * 2], part[previous * 2 + 1], part[index * 2], part[index * 2 + 1]) * view.scale;
        if (distance < nearest) {
          nearest = distance;
          best = shape.feature;
        }
      }
    }
  }
  if (best !== null) return best;
  for (let index = shapes.length - 1; index >= 0; index -= 1) {
    const shape = shapes[index];
    if (shape.kind === "polygon" && insideRings(shape.parts, x, y)) return shape.feature;
  }
  return null;
}
