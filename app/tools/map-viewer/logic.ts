import { writeCsv } from "~/lib/csv";
import { formatJson, type JsonError } from "~/lib/json";
import { pathLengthM, polygonAreaM2 } from "./geodesy";

export type Position = number[];

export type Geometry =
  | { type: "Point"; coordinates: Position }
  | { type: "MultiPoint"; coordinates: Position[] }
  | { type: "LineString"; coordinates: Position[] }
  | { type: "MultiLineString"; coordinates: Position[][] }
  | { type: "Polygon"; coordinates: Position[][] }
  | { type: "MultiPolygon"; coordinates: Position[][][] }
  | { type: "GeometryCollection"; geometries: Geometry[] };

export type MapFormat = "geojson" | "gpx" | "kml";

export type MapFeature = {
  origin: MapFormat;
  name: string | null;
  id?: string | number;
  geometry: Geometry | null;
  properties: Record<string, unknown> | null;
  times?: (string | null)[][];
  gpx?: "wpt" | "rte" | "trk";
};

export type MapProblem =
  | { kind: "empty" }
  | { kind: "json"; error: JsonError }
  | { kind: "notGeoJson" }
  | { kind: "geometry"; feature: number }
  | { kind: "coordinate"; feature: number }
  | { kind: "latitude"; feature: number; value: number }
  | { kind: "longitude"; feature: number; value: number }
  | { kind: "nothing" }
  | { kind: "unreadable" };

export type ParsedMap = { ok: true; format: MapFormat; features: MapFeature[] } | { ok: false; problem: MapProblem };

export type Bounds = { minLon: number; maxLon: number; minLat: number; maxLat: number };

export type Measure = { segments: number[]; lengthM: number; areaM2: number; positions: number; holes: number };

export type Summary = { lengthM: number; areaM2: number; positions: number; located: number; bounds: Bounds | null };

class Failure extends Error {
  problem: MapProblem;

  constructor(problem: MapProblem) {
    super(problem.kind);
    this.problem = problem;
  }
}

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

const geometryTypes = new Set<unknown>(["Point", "MultiPoint", "LineString", "MultiLineString", "Polygon", "MultiPolygon", "GeometryCollection"]);

const nameKeys = ["name", "Name", "NAME", "title", "Title", "nombre", "Nombre", "nome", "label"];

function displayName(properties: Record<string, unknown> | null) {
  if (!properties) return null;
  for (const key of nameKeys) {
    const value = properties[key];
    if ((typeof value === "string" && value.trim()) || typeof value === "number") return String(value).trim();
  }
  return null;
}

function checkPosition(raw: unknown, feature: number): Position {
  if (!Array.isArray(raw) || raw.length < 2) throw new Failure({ kind: "coordinate", feature });
  for (const value of raw) if (typeof value !== "number" || !Number.isFinite(value)) throw new Failure({ kind: "coordinate", feature });
  const [lon, lat] = raw as number[];
  if (lat < -90 || lat > 90) throw new Failure({ kind: "latitude", feature, value: lat });
  if (lon < -360 || lon > 360) throw new Failure({ kind: "longitude", feature, value: lon });
  return raw as number[];
}

function list(raw: unknown, feature: number): unknown[] {
  if (!Array.isArray(raw)) throw new Failure({ kind: "geometry", feature });
  return raw;
}

function checkPositions(raw: unknown, feature: number, minimum: number) {
  const items = list(raw, feature);
  if (items.length > 0 && items.length < minimum) throw new Failure({ kind: "geometry", feature });
  return items.map((item) => checkPosition(item, feature));
}

function checkGeometry(raw: unknown, feature: number): Geometry {
  if (!raw || typeof raw !== "object") throw new Failure({ kind: "geometry", feature });
  const { type, coordinates, geometries } = raw as { type?: unknown; coordinates?: unknown; geometries?: unknown };
  switch (type) {
    case "Point":
      return { type, coordinates: checkPosition(coordinates, feature) };
    case "MultiPoint":
      return { type, coordinates: checkPositions(coordinates, feature, 1) };
    case "LineString":
      return { type, coordinates: checkPositions(coordinates, feature, 2) };
    case "MultiLineString":
      return { type, coordinates: list(coordinates, feature).map((line) => checkPositions(line, feature, 2)) };
    case "Polygon":
      return { type, coordinates: list(coordinates, feature).map((ring) => checkPositions(ring, feature, 3)) };
    case "MultiPolygon":
      return {
        type,
        coordinates: list(coordinates, feature).map((polygon) => list(polygon, feature).map((ring) => checkPositions(ring, feature, 3))),
      };
    case "GeometryCollection":
      return { type, geometries: list(geometries, feature).map((child) => checkGeometry(child, feature)) };
    default:
      throw new Failure({ kind: "geometry", feature });
  }
}

function geoJsonTimes(properties: Record<string, unknown> | null, geometry: Geometry | null) {
  const nested = properties?.coordinateProperties;
  const raw = nested && typeof nested === "object" ? (nested as { times?: unknown }).times : properties?.coordTimes;
  if (!Array.isArray(raw) || !geometry) return undefined;
  const segments = geometry.type === "LineString" ? [raw] : geometry.type === "MultiLineString" ? raw : null;
  if (!segments?.every(Array.isArray)) return undefined;
  return (segments as unknown[][]).map((segment) => segment.map((value) => (typeof value === "string" ? value : null)));
}

function readFeature(raw: unknown, index: number): MapFeature {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Failure({ kind: "geometry", feature: index });
  const item = raw as { geometry?: unknown; properties?: unknown; id?: unknown };
  const properties =
    item.properties && typeof item.properties === "object" && !Array.isArray(item.properties) ? (item.properties as Record<string, unknown>) : null;
  const geometry = item.geometry == null ? null : checkGeometry(item.geometry, index);
  const feature: MapFeature = { origin: "geojson", name: displayName(properties), geometry, properties };
  if (typeof item.id === "string" || typeof item.id === "number") feature.id = item.id;
  const times = geoJsonTimes(properties, geometry);
  if (times) feature.times = times;
  return feature;
}

function readGeoJson(text: string): MapFeature[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    const checked = formatJson(text, "none");
    throw new Failure(checked.valid ? { kind: "notGeoJson" } : { kind: "json", error: checked.error });
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Failure({ kind: "notGeoJson" });
  const root = data as { type?: unknown; features?: unknown };
  if (root.type === "FeatureCollection") {
    if (!Array.isArray(root.features)) throw new Failure({ kind: "notGeoJson" });
    return root.features.map((item, index) => readFeature(item, index + 1));
  }
  if (root.type === "Feature") return [readFeature(root, 1)];
  if (geometryTypes.has(root.type)) return [{ origin: "geojson", name: null, geometry: checkGeometry(root, 1), properties: null }];
  throw new Failure({ kind: "notGeoJson" });
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function xmlText(raw: string) {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>|&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match: string, cdata: string | undefined, entity: string | undefined) => {
      if (cdata !== undefined) return cdata;
      if (!entity) return match;
      if (entity[0] === "#") {
        const code = entity[1] === "x" || entity[1] === "X" ? Number.parseInt(entity.slice(2), 16) : Number.parseInt(entity.slice(1), 10);
        return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
      }
      return entities[entity.toLowerCase()] ?? match;
    })
    .trim();
}

function childText(body: string, tag: string) {
  const match = new RegExp(`<(?:[\\w-]+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>`, "i").exec(body);
  return match ? xmlText(match[1]) : null;
}

function attribute(attributes: string, name: string) {
  return new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, "i").exec(attributes)?.[2] ?? null;
}

function elements(text: string, tag: string) {
  return text.matchAll(new RegExp(`<(?:[\\w-]+:)?${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:[\\w-]+:)?${tag}>)`, "gi"));
}

function textProperties(body: string, tags: string[]) {
  const properties: Record<string, unknown> = {};
  for (const tag of tags) {
    const value = childText(body, tag);
    if (value) properties[tag] = value;
  }
  return properties;
}

function gpxPoint(attributes: string, body: string, feature: number) {
  const lat = attribute(attributes, "lat");
  const lon = attribute(attributes, "lon");
  if (lat === null || lon === null || lat.trim() === "" || lon.trim() === "") throw new Failure({ kind: "coordinate", feature });
  const position = [Number(lon), Number(lat)];
  const elevation = childText(body, "ele");
  if (elevation !== null && elevation !== "" && Number.isFinite(Number(elevation))) position.push(Number(elevation));
  return { position: checkPosition(position, feature), time: childText(body, "time") || null };
}

function readGpx(source: string): MapFeature[] {
  const text = source.replace(/<!--[\s\S]*?-->/g, "");
  const features: MapFeature[] = [];
  for (const [, attributes, body = ""] of elements(text, "wpt")) {
    const index = features.length + 1;
    const point = gpxPoint(attributes, body, index);
    const properties = textProperties(body, ["name", "desc", "cmt", "type", "sym"]);
    features.push({
      origin: "gpx",
      name: displayName(properties),
      geometry: { type: "Point", coordinates: point.position },
      properties,
      times: [[point.time]],
      gpx: "wpt",
    });
  }
  for (const [, , body = ""] of elements(text, "rte")) {
    const index = features.length + 1;
    const head = body.split(/<(?:[\w-]+:)?rtept\b/i)[0];
    const properties = textProperties(head, ["name", "desc", "cmt", "type"]);
    const points = [...elements(body, "rtept")].map(([, attributes, inner = ""]) => gpxPoint(attributes, inner, index));
    if (points.length < 2) continue;
    features.push({
      origin: "gpx",
      name: displayName(properties),
      geometry: { type: "LineString", coordinates: points.map((point) => point.position) },
      properties,
      times: [points.map((point) => point.time)],
      gpx: "rte",
    });
  }
  for (const [, , body = ""] of elements(text, "trk")) {
    const index = features.length + 1;
    const head = body.split(/<(?:[\w-]+:)?trkseg\b/i)[0];
    const properties = textProperties(head, ["name", "desc", "cmt", "type"]);
    const segments = [...elements(body, "trkseg")]
      .map(([, , inner = ""]) => [...elements(inner, "trkpt")].map(([, attributes, point = ""]) => gpxPoint(attributes, point, index)))
      .filter((segment) => segment.length > 1);
    if (segments.length === 0) continue;
    const lines = segments.map((segment) => segment.map((point) => point.position));
    features.push({
      origin: "gpx",
      name: displayName(properties),
      geometry: lines.length === 1 ? { type: "LineString", coordinates: lines[0] } : { type: "MultiLineString", coordinates: lines },
      properties,
      times: segments.map((segment) => segment.map((point) => point.time)),
      gpx: "trk",
    });
  }
  return features;
}

function kmlCoordinates(raw: string, feature: number) {
  const tuples = raw
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((tuple) => tuple.split(",").map((part) => (part.trim() === "" ? Number.NaN : Number(part))));
  const elevated = tuples.some((tuple) => tuple.length > 2 && tuple[2] !== 0);
  return tuples.map((tuple) => checkPosition(elevated && tuple.length > 2 ? tuple.slice(0, 3) : tuple.slice(0, 2), feature));
}

function kmlPolygon(body: string, feature: number): Position[][] {
  const outer = /<(?:[\w-]+:)?outerBoundaryIs\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?outerBoundaryIs>/i.exec(body);
  const coordinates = outer ? childText(outer[1], "coordinates") : null;
  if (coordinates === null) throw new Failure({ kind: "geometry", feature });
  const rings = [kmlCoordinates(coordinates, feature)];
  for (const [, , inner = ""] of elements(body, "innerBoundaryIs")) {
    for (const [, , ring = ""] of elements(inner, "coordinates")) rings.push(kmlCoordinates(xmlText(ring), feature));
  }
  if (rings.some((ring) => ring.length < 3)) throw new Failure({ kind: "geometry", feature });
  return rings;
}

function kmlTrack(body: string, feature: number) {
  const times = [...elements(body, "when")].map(([, , value = ""]) => xmlText(value) || null);
  const positions = [...elements(body, "coord")].map(([, , value = ""]) => {
    const parts = xmlText(value).split(/\s+/).map(Number);
    return checkPosition(parts.length > 2 && parts[2] !== 0 ? parts.slice(0, 3) : parts.slice(0, 2), feature);
  });
  return { positions, times: times.length === positions.length ? times : positions.map(() => null) };
}

function combine(parts: Geometry[]): Geometry | null {
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];
  if (parts.every((part) => part.type === "Point")) return { type: "MultiPoint", coordinates: parts.map((part) => (part as { coordinates: Position }).coordinates) };
  if (parts.every((part) => part.type === "LineString")) {
    return { type: "MultiLineString", coordinates: parts.map((part) => (part as { coordinates: Position[] }).coordinates) };
  }
  if (parts.every((part) => part.type === "Polygon")) {
    return { type: "MultiPolygon", coordinates: parts.map((part) => (part as { coordinates: Position[][] }).coordinates) };
  }
  return { type: "GeometryCollection", geometries: parts };
}

function readKml(source: string): MapFeature[] {
  const text = source.replace(/<!--[\s\S]*?-->/g, "");
  const features: MapFeature[] = [];
  for (const [, , body = ""] of elements(text, "Placemark")) {
    const index = features.length + 1;
    const parts: Geometry[] = [];
    const tracks: (string | null)[][] = [];
    const pattern = /<(?:[\w-]+:)?(Point|LineString|Polygon|Track)\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?\1>/gi;
    for (const [, tag, inner] of body.matchAll(pattern)) {
      const kind = tag.toLowerCase();
      if (kind === "point") {
        const coordinates = kmlCoordinates(childText(inner, "coordinates") ?? "", index);
        if (coordinates.length !== 1) throw new Failure({ kind: "geometry", feature: index });
        parts.push({ type: "Point", coordinates: coordinates[0] });
      } else if (kind === "linestring") {
        const coordinates = kmlCoordinates(childText(inner, "coordinates") ?? "", index);
        if (coordinates.length < 2) throw new Failure({ kind: "geometry", feature: index });
        parts.push({ type: "LineString", coordinates });
      } else if (kind === "polygon") {
        parts.push({ type: "Polygon", coordinates: kmlPolygon(inner, index) });
      } else {
        const track = kmlTrack(inner, index);
        if (track.positions.length < 2) continue;
        parts.push({ type: "LineString", coordinates: track.positions });
        tracks.push(track.times);
      }
    }
    const properties: Record<string, unknown> = textProperties(body.split(/<(?:[\w-]+:)?(?:Point|LineString|Polygon|MultiGeometry|Track)\b/i)[0], ["name", "description"]);
    for (const [, attributes, inner = ""] of elements(body, "Data")) {
      const key = attribute(attributes, "name");
      if (key) properties[key] = childText(inner, "value") ?? "";
    }
    for (const [, attributes, inner = ""] of elements(body, "SimpleData")) {
      const key = attribute(attributes, "name");
      if (key) properties[key] = xmlText(inner);
    }
    const feature: MapFeature = { origin: "kml", name: displayName(properties), geometry: combine(parts), properties };
    if (tracks.length > 0 && parts.every((part) => part.type === "LineString") && tracks.length === parts.length) feature.times = tracks;
    features.push(feature);
  }
  return features;
}

function detectFormat(text: string): MapFormat {
  const start = text.trimStart().slice(0, 4096);
  if (!start.startsWith("<")) return "geojson";
  if (/<(?:[\w-]+:)?gpx\b/i.test(start)) return "gpx";
  return "kml";
}

export function parseMap(source: string): ParsedMap {
  const text = source.replace(/^﻿/, "");
  if (!text.trim()) return { ok: false, problem: { kind: "empty" } };
  const format = detectFormat(text);
  try {
    const features = format === "gpx" ? readGpx(text) : format === "kml" ? readKml(text) : readGeoJson(text);
    if (!features.some((feature) => feature.geometry && countPositions(feature.geometry) > 0)) return { ok: false, problem: { kind: "nothing" } };
    return { ok: true, format, features };
  } catch (error) {
    return { ok: false, problem: error instanceof Failure ? error.problem : { kind: "unreadable" } };
  }
}

export function forEachLine(geometry: Geometry, visit: (line: Position[], part: number) => void) {
  let part = 0;
  const walk = (item: Geometry) => {
    if (item.type === "LineString") visit(item.coordinates, part++);
    else if (item.type === "MultiLineString") for (const line of item.coordinates) visit(line, part++);
    else if (item.type === "GeometryCollection") item.geometries.forEach(walk);
  };
  walk(geometry);
}

export function forEachPolygon(geometry: Geometry, visit: (rings: Position[][]) => void) {
  const walk = (item: Geometry) => {
    if (item.type === "Polygon") visit(item.coordinates);
    else if (item.type === "MultiPolygon") item.coordinates.forEach(visit);
    else if (item.type === "GeometryCollection") item.geometries.forEach(walk);
  };
  walk(geometry);
}

export function forEachPoint(geometry: Geometry, visit: (position: Position) => void) {
  const walk = (item: Geometry) => {
    if (item.type === "Point") visit(item.coordinates);
    else if (item.type === "MultiPoint") item.coordinates.forEach(visit);
    else if (item.type === "GeometryCollection") item.geometries.forEach(walk);
  };
  walk(geometry);
}

export function forEachPosition(geometry: Geometry, visit: (position: Position) => void) {
  forEachPoint(geometry, visit);
  forEachLine(geometry, (line) => line.forEach(visit));
  forEachPolygon(geometry, (rings) => {
    for (const ring of rings) ring.forEach(visit);
  });
}

function countPositions(geometry: Geometry) {
  let count = 0;
  forEachPosition(geometry, () => {
    count += 1;
  });
  return count;
}

export function measureFeature(feature: MapFeature): Measure {
  const segments: number[] = [];
  let areaM2 = 0;
  let holes = 0;
  if (!feature.geometry) return { segments, lengthM: 0, areaM2, positions: 0, holes };
  forEachLine(feature.geometry, (line) => segments.push(pathLengthM(line)));
  forEachPolygon(feature.geometry, (rings) => {
    areaM2 += polygonAreaM2(rings);
    holes += Math.max(rings.length - 1, 0);
  });
  return { segments, lengthM: segments.reduce((sum, value) => sum + value, 0), areaM2, positions: countPositions(feature.geometry), holes };
}

export function summarize(features: MapFeature[], measures: Measure[]): Summary {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let located = 0;
  for (const feature of features) {
    if (!feature.geometry) continue;
    located += 1;
    forEachPosition(feature.geometry, (position) => {
      if (position[0] < minLon) minLon = position[0];
      if (position[0] > maxLon) maxLon = position[0];
      if (position[1] < minLat) minLat = position[1];
      if (position[1] > maxLat) maxLat = position[1];
    });
  }
  return {
    lengthM: measures.reduce((sum, item) => sum + item.lengthM, 0),
    areaM2: measures.reduce((sum, item) => sum + item.areaM2, 0),
    positions: measures.reduce((sum, item) => sum + item.positions, 0),
    located,
    bounds: Number.isFinite(minLon) ? { minLon, maxLon, minLat, maxLat } : null,
  };
}

function exportProperties(feature: MapFeature) {
  if (feature.origin === "geojson") return feature.properties;
  const properties: Record<string, unknown> = { ...(feature.properties ?? {}) };
  const times = feature.times && feature.geometry?.type !== "Point" ? feature.times : null;
  if (times?.some((segment) => segment.some((time) => time !== null))) {
    properties.coordinateProperties = { times: feature.geometry?.type === "MultiLineString" ? times : times[0] };
  }
  if (feature.gpx === "wpt" && feature.times?.[0]?.[0]) properties.time = feature.times[0][0];
  return properties;
}

export function toGeoJsonString(features: MapFeature[]) {
  const collection = {
    type: "FeatureCollection",
    features: features.map((feature) => ({
      type: "Feature",
      ...(feature.id === undefined ? {} : { id: feature.id }),
      properties: exportProperties(feature),
      geometry: feature.geometry,
    })),
  };
  const positions = features.reduce((sum, feature) => sum + (feature.geometry ? countPositions(feature.geometry) : 0), 0);
  return `${JSON.stringify(collection, null, positions > 20000 ? undefined : 2)}\n`;
}

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function wrapLon(lon: number) {
  return lon >= -180 && lon <= 180 ? lon : ((((lon + 180) % 360) + 360) % 360) - 180;
}

function textOf(feature: MapFeature, key: string) {
  const value = feature.properties?.[key];
  return typeof value === "string" || typeof value === "number" ? String(value) : null;
}

function gpxDetails(feature: MapFeature) {
  const name = feature.name ?? textOf(feature, "name");
  const desc = textOf(feature, "desc") ?? textOf(feature, "description");
  return `${name ? `<name>${escapeXml(name)}</name>` : ""}${desc ? `<desc>${escapeXml(desc)}</desc>` : ""}`;
}

function gpxPointXml(tag: string, position: Position, time: string | null | undefined, inner = "") {
  const elevation = position.length > 2 && Number.isFinite(position[2]) ? `<ele>${position[2]}</ele>` : "";
  const stamp = time ? `<time>${escapeXml(time)}</time>` : "";
  const body = `${elevation}${stamp}${inner}`;
  const open = `<${tag} lat="${position[1]}" lon="${wrapLon(position[0])}"`;
  return body ? `${open}>${body}</${tag}>` : `${open}/>`;
}

export function toGpxString(features: MapFeature[]) {
  const waypoints: string[] = [];
  const routes: string[] = [];
  const tracks: string[] = [];
  for (const feature of features) {
    if (!feature.geometry) continue;
    const details = gpxDetails(feature);
    let pointIndex = 0;
    forEachPoint(feature.geometry, (position) => {
      waypoints.push(`  ${gpxPointXml("wpt", position, feature.times?.[0]?.[pointIndex], details)}`);
      pointIndex += 1;
    });
    const segments: string[] = [];
    forEachLine(feature.geometry, (line, part) => {
      if (feature.gpx === "rte") {
        routes.push(`  <rte>${details}\n${line.map((position, index) => `    ${gpxPointXml("rtept", position, feature.times?.[part]?.[index])}`).join("\n")}\n  </rte>`);
        return;
      }
      segments.push(`    <trkseg>\n${line.map((position, index) => `      ${gpxPointXml("trkpt", position, feature.times?.[part]?.[index])}`).join("\n")}\n    </trkseg>`);
    });
    forEachPolygon(feature.geometry, (rings) => {
      for (const ring of rings) segments.push(`    <trkseg>\n${ring.map((position) => `      ${gpxPointXml("trkpt", position, null)}`).join("\n")}\n    </trkseg>`);
    });
    if (segments.length > 0) tracks.push(`  <trk>${details}\n${segments.join("\n")}\n  </trk>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Frikit" xmlns="http://www.topografix.com/GPX/1/1">\n${[...waypoints, ...routes, ...tracks].join("\n")}\n</gpx>\n`;
}

function kmlCoordinatesText(positions: Position[]) {
  return positions.map((position) => `${wrapLon(position[0])},${position[1]}${position.length > 2 ? `,${position[2]}` : ""}`).join(" ");
}

function kmlGeometry(geometry: Geometry): string {
  switch (geometry.type) {
    case "Point":
      return `<Point><coordinates>${kmlCoordinatesText([geometry.coordinates])}</coordinates></Point>`;
    case "LineString":
      return `<LineString><coordinates>${kmlCoordinatesText(geometry.coordinates)}</coordinates></LineString>`;
    case "Polygon": {
      const [outer, ...inner] = geometry.coordinates;
      if (!outer) return "";
      const holes = inner.map((ring) => `<innerBoundaryIs><LinearRing><coordinates>${kmlCoordinatesText(ring)}</coordinates></LinearRing></innerBoundaryIs>`).join("");
      return `<Polygon><outerBoundaryIs><LinearRing><coordinates>${kmlCoordinatesText(outer)}</coordinates></LinearRing></outerBoundaryIs>${holes}</Polygon>`;
    }
    case "MultiPoint":
      return `<MultiGeometry>${geometry.coordinates.map((coordinates) => kmlGeometry({ type: "Point", coordinates })).join("")}</MultiGeometry>`;
    case "MultiLineString":
      return `<MultiGeometry>${geometry.coordinates.map((coordinates) => kmlGeometry({ type: "LineString", coordinates })).join("")}</MultiGeometry>`;
    case "MultiPolygon":
      return `<MultiGeometry>${geometry.coordinates.map((coordinates) => kmlGeometry({ type: "Polygon", coordinates })).join("")}</MultiGeometry>`;
    case "GeometryCollection":
      return `<MultiGeometry>${geometry.geometries.map(kmlGeometry).join("")}</MultiGeometry>`;
  }
}

export function toKmlString(features: MapFeature[]) {
  const marks = features
    .filter((feature) => feature.geometry)
    .map((feature) => {
      const name = feature.name ? `<name>${escapeXml(feature.name)}</name>` : "";
      const description = textOf(feature, "description") ?? textOf(feature, "desc");
      return `    <Placemark>${name}${description ? `<description>${escapeXml(description)}</description>` : ""}${kmlGeometry(feature.geometry as Geometry)}</Placemark>`;
    });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document>\n${marks.join("\n")}\n  </Document>\n</kml>\n`;
}

export function toCoordsCsv(features: MapFeature[]) {
  const rows: string[][] = [["name", "type", "part", "lon", "lat", "ele", "time"]];
  const row = (feature: MapFeature, type: string, part: number, position: Position, time?: string | null) =>
    rows.push([feature.name ?? "", type, String(part), String(position[0]), String(position[1]), position.length > 2 ? String(position[2]) : "", time ?? ""]);
  for (const feature of features) {
    if (!feature.geometry) continue;
    let point = 0;
    forEachPoint(feature.geometry, (position) => {
      row(feature, "Point", 1, position, feature.times?.[0]?.[point]);
      point += 1;
    });
    forEachLine(feature.geometry, (line, part) => {
      line.forEach((position, index) => row(feature, "LineString", part + 1, position, feature.times?.[part]?.[index]));
    });
    let ring = 0;
    forEachPolygon(feature.geometry, (rings) => {
      for (const positions of rings) {
        ring += 1;
        for (const position of positions) row(feature, "Polygon", ring, position);
      }
    });
  }
  return writeCsv(rows);
}
