import { writeCsv } from "~/lib/csv";

export type LngLat = [number, number]; // [lon, lat]

export type MapGeometry =
  | { type: "Point"; coordinates: LngLat }
  | { type: "LineString"; coordinates: LngLat[] }
  | { type: "Polygon"; coordinates: LngLat[][] };

export type MapFeature = {
  id: string;
  name: string;
  geometry: MapGeometry;
  properties: Record<string, string | number | boolean>;
};

export type MapBounds = { minLon: number; maxLon: number; minLat: number; maxLat: number };

export type MapStats = {
  features: number;
  points: number;
  lines: number;
  polygons: number;
  distanceKm: number;
  areaKm2: number;
  bounds: MapBounds;
};

export const sampleGeoJson = JSON.stringify(
  {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: { name: "Ruta Lima – Paracas – Nazca", tipo: "Carretera Panamericana Sur" },
        geometry: {
          type: "LineString",
          coordinates: [
            [-77.0428, -12.0464],
            [-76.386, -13.076],
            [-76.2508, -13.8357],
            [-75.7286, -14.0678],
            [-74.9389, -14.835],
          ],
        },
      },
      {
        type: "Feature",
        properties: { name: "Reserva Nacional de Paracas", tipo: "Área protegida" },
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [-76.48, -13.78],
              [-76.12, -13.78],
              [-76.12, -14.12],
              [-76.48, -14.12],
              [-76.48, -13.78],
            ],
          ],
        },
      },
      { type: "Feature", properties: { name: "Lima", poblacion: 10092000 }, geometry: { type: "Point", coordinates: [-77.0428, -12.0464] } },
      { type: "Feature", properties: { name: "Paracas", region: "Ica" }, geometry: { type: "Point", coordinates: [-76.2508, -13.8357] } },
      { type: "Feature", properties: { name: "Nazca", region: "Ica" }, geometry: { type: "Point", coordinates: [-74.9389, -14.835] } },
    ],
  },
  null,
  2,
);

function cleanProps(raw: unknown): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") out[k] = v;
  }
  return out;
}

function toCoord(raw: unknown): LngLat | null {
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const lon = Number(raw[0]);
  const lat = Number(raw[1]);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  return [Math.max(-180, Math.min(180, lon)), Math.max(-85, Math.min(85, lat))];
}

function pushGeometry(
  geom: unknown,
  props: Record<string, string | number | boolean>,
  out: MapFeature[],
) {
  if (!geom || typeof geom !== "object") return;
  const g = geom as { type?: string; coordinates?: unknown; geometries?: unknown[] };
  const name = String(props.name ?? props.title ?? props.nombre ?? `Elemento ${out.length + 1}`);
  if (g.type === "Point") {
    const c = toCoord(g.coordinates);
    if (c) out.push({ id: `f-${out.length + 1}`, name, geometry: { type: "Point", coordinates: c }, properties: props });
  } else if (g.type === "MultiPoint" && Array.isArray(g.coordinates)) {
    for (const raw of g.coordinates) {
      const c = toCoord(raw);
      if (c) out.push({ id: `f-${out.length + 1}`, name, geometry: { type: "Point", coordinates: c }, properties: props });
    }
  } else if (g.type === "LineString" && Array.isArray(g.coordinates)) {
    const coords = g.coordinates.map(toCoord).filter((c): c is LngLat => c !== null);
    if (coords.length >= 2) out.push({ id: `f-${out.length + 1}`, name, geometry: { type: "LineString", coordinates: coords }, properties: props });
  } else if (g.type === "MultiLineString" && Array.isArray(g.coordinates)) {
    for (const line of g.coordinates) {
      if (!Array.isArray(line)) continue;
      const coords = line.map(toCoord).filter((c): c is LngLat => c !== null);
      if (coords.length >= 2) out.push({ id: `f-${out.length + 1}`, name, geometry: { type: "LineString", coordinates: coords }, properties: props });
    }
  } else if (g.type === "Polygon" && Array.isArray(g.coordinates)) {
    const rings = g.coordinates
      .filter(Array.isArray)
      .map((ring) => ring.map(toCoord).filter((c): c is LngLat => c !== null))
      .filter((ring) => ring.length >= 3);
    if (rings.length > 0) out.push({ id: `f-${out.length + 1}`, name, geometry: { type: "Polygon", coordinates: rings }, properties: props });
  } else if (g.type === "MultiPolygon" && Array.isArray(g.coordinates)) {
    for (const poly of g.coordinates) {
      if (!Array.isArray(poly)) continue;
      const rings = poly
        .filter(Array.isArray)
        .map((ring) => ring.map(toCoord).filter((c): c is LngLat => c !== null))
        .filter((ring) => ring.length >= 3);
      if (rings.length > 0) out.push({ id: `f-${out.length + 1}`, name, geometry: { type: "Polygon", coordinates: rings }, properties: props });
    }
  } else if (g.type === "GeometryCollection" && Array.isArray(g.geometries)) {
    for (const child of g.geometries) pushGeometry(child, props, out);
  }
}

export function parseGeoJson(text: string): MapFeature[] {
  const parsed = JSON.parse(text) as { type?: string; features?: unknown[]; geometry?: unknown; properties?: unknown };
  const out: MapFeature[] = [];
  if (parsed.type === "FeatureCollection" && Array.isArray(parsed.features)) {
    for (const feat of parsed.features) {
      if (!feat || typeof feat !== "object") continue;
      const f = feat as { geometry?: unknown; properties?: unknown };
      pushGeometry(f.geometry, cleanProps(f.properties), out);
    }
  } else if (parsed.type === "Feature") {
    pushGeometry(parsed.geometry, cleanProps(parsed.properties), out);
  } else {
    pushGeometry(parsed, {}, out);
  }
  return out;
}

export function parseGpx(xml: string): MapFeature[] {
  const out: MapFeature[] = [];
  // Waypoints
  for (const match of xml.matchAll(/<wpt\b([^>]*)>([\s\S]*?)<\/wpt>/gi)) {
    const attrs = match[1];
    const body = match[2];
    const lat = Number(attrs.match(/lat=["']([^"']+)["']/i)?.[1]);
    const lon = Number(attrs.match(/lon=["']([^"']+)["']/i)?.[1]);
    const name = body.match(/<name>([\s\S]*?)<\/name>/i)?.[1]?.trim() || `Waypoint ${out.length + 1}`;
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      out.push({ id: `f-${out.length + 1}`, name, geometry: { type: "Point", coordinates: [lon, lat] }, properties: { name, source: "gpx" } });
    }
  }
  // Tracks / Routes
  for (const blockMatch of xml.matchAll(/<(trk|rte)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const body = blockMatch[2];
    const name = body.match(/<name>([\s\S]*?)<\/name>/i)?.[1]?.trim() || `Track ${out.length + 1}`;
    const coords: LngLat[] = [];
    for (const pt of body.matchAll(/<(?:trkpt|rtept)\b([^>]*)>/gi)) {
      const attrs = pt[1];
      const lat = Number(attrs.match(/lat=["']([^"']+)["']/i)?.[1]);
      const lon = Number(attrs.match(/lon=["']([^"']+)["']/i)?.[1]);
      if (Number.isFinite(lat) && Number.isFinite(lon)) coords.push([lon, lat]);
    }
    if (coords.length >= 2) {
      out.push({ id: `f-${out.length + 1}`, name, geometry: { type: "LineString", coordinates: coords }, properties: { name, points: coords.length } });
    }
  }
  return out;
}

function parseKmlCoords(raw: string): LngLat[] {
  return raw
    .trim()
    .split(/\s+/)
    .map((tuple) => {
      const parts = tuple.split(",").map(Number);
      if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return null;
      return [parts[0], parts[1]] as LngLat;
    })
    .filter((c): c is LngLat => c !== null);
}

export function parseKml(xml: string): MapFeature[] {
  const out: MapFeature[] = [];
  for (const match of xml.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi)) {
    const body = match[1];
    const name = body.match(/<name>([\s\S]*?)<\/name>/i)?.[1]?.trim() || `Placemark ${out.length + 1}`;
    const desc = body.match(/<description>([\s\S]*?)<\/description>/i)?.[1]?.trim();
    const props: Record<string, string> = { name, ...(desc ? { description: desc } : {}) };

    const polyMatch = body.match(/<Polygon\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/Polygon>/i);
    if (polyMatch) {
      const ring = parseKmlCoords(polyMatch[1]);
      if (ring.length >= 3) {
        out.push({ id: `f-${out.length + 1}`, name, geometry: { type: "Polygon", coordinates: [ring] }, properties: props });
        continue;
      }
    }
    const lineMatch = body.match(/<LineString\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/LineString>/i);
    if (lineMatch) {
      const line = parseKmlCoords(lineMatch[1]);
      if (line.length >= 2) {
        out.push({ id: `f-${out.length + 1}`, name, geometry: { type: "LineString", coordinates: line }, properties: props });
        continue;
      }
    }
    const pointMatch = body.match(/<Point\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/Point>/i);
    if (pointMatch) {
      const pts = parseKmlCoords(pointMatch[1]);
      if (pts[0]) {
        out.push({ id: `f-${out.length + 1}`, name, geometry: { type: "Point", coordinates: pts[0] }, properties: props });
      }
    }
  }
  return out;
}

export function parseMapText(text: string, fileName = ""): MapFeature[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (/\.gpx$/i.test(fileName) || /<gpx\b/i.test(trimmed)) return parseGpx(trimmed);
  if (/\.kml$/i.test(fileName) || /<kml\b|<Placemark\b/i.test(trimmed)) return parseKml(trimmed);
  return parseGeoJson(trimmed);
}

const EARTH_RADIUS_KM = 6371.0088;

export function haversineKm(a: LngLat, b: LngLat): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function ringAreaKm2(ring: LngLat[]): number {
  if (ring.length < 3) return 0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  let sum = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [lon1, lat1] = ring[i];
    const [lon2, lat2] = ring[(i + 1) % ring.length];
    sum += toRad(lon2 - lon1) * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)));
  }
  return Math.abs((sum * EARTH_RADIUS_KM * EARTH_RADIUS_KM) / 2);
}

export function allCoordsOf(features: MapFeature[]): LngLat[] {
  const pts: LngLat[] = [];
  for (const f of features) {
    if (f.geometry.type === "Point") pts.push(f.geometry.coordinates);
    else if (f.geometry.type === "LineString") pts.push(...f.geometry.coordinates);
    else for (const ring of f.geometry.coordinates) pts.push(...ring);
  }
  return pts;
}

export function computeMapStats(features: MapFeature[]): MapStats {
  let points = 0;
  let lines = 0;
  let polygons = 0;
  let distanceKm = 0;
  let areaKm2 = 0;

  for (const f of features) {
    if (f.geometry.type === "Point") {
      points += 1;
    } else if (f.geometry.type === "LineString") {
      lines += 1;
      for (let i = 1; i < f.geometry.coordinates.length; i += 1) {
        distanceKm += haversineKm(f.geometry.coordinates[i - 1], f.geometry.coordinates[i]);
      }
    } else {
      polygons += 1;
      if (f.geometry.coordinates[0]) areaKm2 += ringAreaKm2(f.geometry.coordinates[0]);
    }
  }

  const coords = allCoordsOf(features);
  const bounds: MapBounds = coords.length
    ? {
        minLon: Math.min(...coords.map((c) => c[0])),
        maxLon: Math.max(...coords.map((c) => c[0])),
        minLat: Math.min(...coords.map((c) => c[1])),
        maxLat: Math.max(...coords.map((c) => c[1])),
      }
    : { minLon: -80, maxLon: -70, minLat: -18, maxLat: -10 };

  return {
    features: features.length,
    points,
    lines,
    polygons,
    distanceKm: Number(distanceKm.toFixed(2)),
    areaKm2: Number(areaKm2.toFixed(2)),
    bounds,
  };
}

export function mercatorY(lat: number): number {
  const rad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

export function toGeoJsonString(features: MapFeature[]): string {
  return JSON.stringify(
    {
      type: "FeatureCollection",
      features: features.map((f) => ({ type: "Feature", properties: { name: f.name, ...f.properties }, geometry: f.geometry })),
    },
    null,
    2,
  );
}

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function toGpxString(features: MapFeature[]): string {
  const body: string[] = [];
  for (const f of features) {
    if (f.geometry.type === "Point") {
      const [lon, lat] = f.geometry.coordinates;
      body.push(`  <wpt lat="${lat}" lon="${lon}"><name>${escapeXml(f.name)}</name></wpt>`);
    } else if (f.geometry.type === "LineString") {
      const pts = f.geometry.coordinates.map(([lon, lat]) => `      <trkpt lat="${lat}" lon="${lon}" />`).join("\n");
      body.push(`  <trk><name>${escapeXml(f.name)}</name><trkseg>\n${pts}\n  </trkseg></trk>`);
    } else if (f.geometry.coordinates[0]) {
      const pts = f.geometry.coordinates[0].map(([lon, lat]) => `      <trkpt lat="${lat}" lon="${lon}" />`).join("\n");
      body.push(`  <trk><name>${escapeXml(f.name)}</name><trkseg>\n${pts}\n  </trkseg></trk>`);
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="frikit" xmlns="http://www.topografix.com/GPX/1/1">\n${body.join("\n")}\n</gpx>\n`;
}

export function toKmlString(features: MapFeature[]): string {
  const marks: string[] = [];
  for (const f of features) {
    if (f.geometry.type === "Point") {
      const [lon, lat] = f.geometry.coordinates;
      marks.push(`    <Placemark><name>${escapeXml(f.name)}</name><Point><coordinates>${lon},${lat},0</coordinates></Point></Placemark>`);
    } else if (f.geometry.type === "LineString") {
      const str = f.geometry.coordinates.map(([lon, lat]) => `${lon},${lat},0`).join(" ");
      marks.push(`    <Placemark><name>${escapeXml(f.name)}</name><LineString><coordinates>${str}</coordinates></LineString></Placemark>`);
    } else if (f.geometry.coordinates[0]) {
      const str = f.geometry.coordinates[0].map(([lon, lat]) => `${lon},${lat},0`).join(" ");
      marks.push(
        `    <Placemark><name>${escapeXml(f.name)}</name><Polygon><outerBoundaryIs><LinearRing><coordinates>${str}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`,
      );
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document>\n${marks.join("\n")}\n  </Document>\n</kml>\n`;
}

export function toCoordsCsv(features: MapFeature[]): string {
  const rows: string[][] = [["name", "type", "lon", "lat"]];
  for (const f of features) {
    if (f.geometry.type === "Point") {
      rows.push([f.name, "Point", String(f.geometry.coordinates[0]), String(f.geometry.coordinates[1])]);
    } else if (f.geometry.type === "LineString") {
      for (const [lon, lat] of f.geometry.coordinates) rows.push([f.name, "LineString", String(lon), String(lat)]);
    } else if (f.geometry.coordinates[0]) {
      for (const [lon, lat] of f.geometry.coordinates[0]) rows.push([f.name, "Polygon", String(lon), String(lat)]);
    }
  }
  return writeCsv(rows);
}
