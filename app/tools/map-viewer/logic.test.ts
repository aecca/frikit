import { describe, expect, it } from "vitest";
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

const a = 6378137;
const f = 1 / 298.257223563;
const e2 = f * (2 - f);
const radians = Math.PI / 180;

function features(source: string): MapFeature[] {
  const parsed = parseMap(source);
  if (!parsed.ok) throw new Error(`unexpected problem ${JSON.stringify(parsed.problem)}`);
  return parsed.features;
}

function problem(source: string): MapProblem {
  const parsed = parseMap(source);
  if (parsed.ok) throw new Error("expected a problem");
  return parsed.problem;
}

function trackPoints(lon: number, lat: number, dLon: number, dLat: number, minute: number) {
  return Array.from(
    { length: 9 },
    (_, index) =>
      `      <trkpt lat="${lat + dLat * index}" lon="${lon + dLon * index}"><ele>${100 + index}</ele><time>2026-11-01T10:${String(minute + index).padStart(2, "0")}:00Z</time></trkpt>`,
  ).join("\n");
}

const twoSegments = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<gpx version="1.1" creator="test" xmlns="http://www.topografix.com/GPX/1/1">',
  "  <!-- <trk><name>Comentado</name></trk> -->",
  '  <wpt lat="-12.0464" lon="-77.0428"><ele>154</ele><time>2026-11-01T09:00:00Z</time><name><![CDATA[Plaza <Mayor>]]></name></wpt>',
  "  <trk><name>Lima &amp; Callao</name><desc>Dos tramos</desc>",
  "    <trkseg>",
  trackPoints(0, 0, 0.005, 0, 0),
  "    </trkseg>",
  "    <trkseg>",
  trackPoints(0.3, 0, 0, 0.005, 20),
  "    </trkseg>",
  "  </trk>",
  "</gpx>",
].join("\n");

const kml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2">',
  "<Document>",
  "<Placemark><name><![CDATA[Parque & lago]]></name>",
  '<ExtendedData><Data name="zona"><value>Norte</value></Data></ExtendedData>',
  "<Polygon><outerBoundaryIs><LinearRing><coordinates>0,0,0 1,0,0 1,1,0 0,1,0 0,0,0</coordinates></LinearRing></outerBoundaryIs>",
  "<innerBoundaryIs><LinearRing><coordinates>0.25,0.25 0.25,0.75 0.75,0.75 0.75,0.25 0.25,0.25</coordinates></LinearRing></innerBoundaryIs></Polygon>",
  "</Placemark>",
  "<Placemark><name>Vuelta</name><gx:Track><when>2026-11-01T10:00:00Z</when><when>2026-11-01T10:01:00Z</when>",
  "<gx:coord>-77.04 -12.04 150</gx:coord><gx:coord>-77.03 -12.03 151</gx:coord></gx:Track></Placemark>",
  "<Placemark><name>Dos puntos</name><MultiGeometry><Point><coordinates>-77,-12</coordinates></Point><Point><coordinates>-76,-13</coordinates></Point></MultiGeometry></Placemark>",
  "</Document>",
  "</kml>",
].join("\n");

describe("map-viewer logic", () => {
  it("reads the sample", () => {
    const sample = features(sampleGeoJson);
    expect(sample).toHaveLength(5);
    const measures = sample.map(measureFeature);
    const summary = summarize(sample, measures);
    expect(summary.lengthM / 1000).toBeGreaterThan(400);
    expect(summary.lengthM / 1000).toBeLessThan(404);
    expect(summary.areaM2 / 1e6).toBeGreaterThan(1450);
    expect(summary.areaM2 / 1e6).toBeLessThan(1480);
    expect(summary.located).toBe(5);
    expect(summary.bounds).toEqual({ minLon: -77.0428, maxLon: -74.9389, minLat: -14.835, maxLat: -12.0464 });
  });

  it("measures each GPX segment without joining them", () => {
    const [waypoint, track] = features(twoSegments);
    expect(waypoint.name).toBe("Plaza <Mayor>");
    expect(waypoint.geometry).toEqual({ type: "Point", coordinates: [-77.0428, -12.0464, 154] });
    expect(track.name).toBe("Lima & Callao");
    expect(track.properties).toEqual({ name: "Lima & Callao", desc: "Dos tramos" });
    expect(track.geometry?.type).toBe("MultiLineString");
    const measure = measureFeature(track);
    expect(measure.segments).toHaveLength(2);
    expect(measure.segments[0]).toBeCloseTo(a * 0.04 * radians, 2);
    expect(measure.segments[1]).toBeCloseTo(a * (1 - e2) * 0.04 * radians, 1);
    expect(measure.lengthM).toBeCloseTo(measure.segments[0] + measure.segments[1], 6);
    expect(measure.lengthM).toBeLessThan(9000);
    expect(measure.positions).toBe(18);
  });

  it("keeps elevation and time in GPX, GeoJSON and CSV exports", () => {
    const source = features(twoSegments);
    const gpx = toGpxString(source);
    expect(gpx.match(/<trkseg>/g)).toHaveLength(2);
    expect(gpx).toContain('<trkpt lat="0" lon="0"><ele>100</ele><time>2026-11-01T10:00:00Z</time></trkpt>');
    expect(gpx).toContain("<name>Lima &amp; Callao</name><desc>Dos tramos</desc>");
    expect(gpx).toContain("<name>Plaza &lt;Mayor&gt;</name>");
    expect(gpx).not.toContain("&amp;amp;");
    const again = features(gpx);
    expect(again.map((feature) => feature.geometry)).toEqual(source.map((feature) => feature.geometry));
    expect(again.map((feature) => feature.times)).toEqual(source.map((feature) => feature.times));

    const geojson = JSON.parse(toGeoJsonString(source));
    expect(geojson.features[1].properties.coordinateProperties.times[1][0]).toBe("2026-11-01T10:20:00Z");
    expect(geojson.features[0].properties.time).toBe("2026-11-01T09:00:00Z");
    expect(features(toGeoJsonString(source))[1].times).toEqual(source[1].times);

    const csv = toCoordsCsv(source).split(/\r?\n/);
    expect(csv[0]).toBe("name,type,part,lon,lat,ele,time");
    expect(csv).toContain("Plaza <Mayor>,Point,1,-77.0428,-12.0464,154,2026-11-01T09:00:00Z");
    expect(csv).toContain("Lima & Callao,LineString,2,0.3,0,100,2026-11-01T10:20:00Z");
  });

  it("reads KML polygons with holes, tracks and multi-geometries", () => {
    const [park, lap, pair] = features(kml);
    expect(park.name).toBe("Parque & lago");
    expect(park.properties).toEqual({ name: "Parque & lago", zona: "Norte" });
    const measure = measureFeature(park);
    expect(measure.holes).toBe(1);
    expect(measure.areaM2 / 1e6).toBeGreaterThan(9230);
    expect(measure.areaM2 / 1e6).toBeLessThan(9233);
    expect(lap.geometry).toEqual({
      type: "LineString",
      coordinates: [
        [-77.04, -12.04, 150],
        [-77.03, -12.03, 151],
      ],
    });
    expect(lap.times).toEqual([["2026-11-01T10:00:00Z", "2026-11-01T10:01:00Z"]]);
    expect(pair.geometry?.type).toBe("MultiPoint");

    const again = features(toKmlString([park, lap, pair]));
    expect(again.map((feature) => feature.geometry)).toEqual([park.geometry, lap.geometry, pair.geometry]);
    expect(again[0].name).toBe("Parque & lago");
  });

  it("exports GeoJSON without touching properties or coordinates", () => {
    const source = JSON.stringify({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          id: "m1",
          properties: { nombre: "Mina", datos: { altura: 4200 }, lista: [1, 2] },
          geometry: { type: "Point", coordinates: [10, 89.9] },
        },
        { type: "Feature", properties: { nota: "sin lugar" }, geometry: null },
        {
          type: "Feature",
          properties: null,
          geometry: {
            type: "MultiLineString",
            coordinates: [
              [
                [0, 0],
                [0, 1],
              ],
              [
                [5, 5],
                [5, 6],
              ],
            ],
          },
        },
      ],
    });
    const read = features(source);
    expect(read[0].name).toBe("Mina");
    expect(read[1].geometry).toBeNull();
    expect(measureFeature(read[2]).segments).toHaveLength(2);
    expect(JSON.parse(toGeoJsonString(read))).toEqual(JSON.parse(source));
  });

  it("accepts bare geometries, a BOM and a single feature", () => {
    expect(features('﻿{"type":"Point","coordinates":[-77,-12]}')[0].geometry).toEqual({ type: "Point", coordinates: [-77, -12] });
    expect(features('{"type":"Feature","properties":{"name":"A"},"geometry":{"type":"Point","coordinates":[1,2]}}')[0].name).toBe("A");
  });

  it("explains what is wrong", () => {
    expect(problem("")).toEqual({ kind: "empty" });
    expect(problem("  \n ")).toEqual({ kind: "empty" });
    const broken = problem('{\n  "type": "FeatureCollection",\n  "features": [\n    {"type": "Feature" "geometry": null}\n  ]\n}');
    expect(broken.kind).toBe("json");
    if (broken.kind === "json") expect(broken.error.line).toBe(4);
    expect(problem('{"type":"Topology","objects":{}}')).toEqual({ kind: "notGeoJson" });
    expect(problem("[1, 2]")).toEqual({ kind: "notGeoJson" });
    expect(problem('{"type":"Point","coordinates":[19.4326,-99.1332]}')).toEqual({ kind: "latitude", feature: 1, value: -99.1332 });
    expect(problem('{"type":"Point","coordinates":[400,10]}')).toEqual({ kind: "longitude", feature: 1, value: 400 });
    expect(problem('{"type":"FeatureCollection","features":[{"type":"Feature","geometry":{"type":"Point","coordinates":[1,1]}},{"type":"Feature","geometry":{"type":"Point","coordinates":["a",1]}}]}')).toEqual({
      kind: "coordinate",
      feature: 2,
    });
    expect(problem('{"type":"LineString","coordinates":[[1,1]]}')).toEqual({ kind: "geometry", feature: 1 });
    expect(problem('{"type":"Feature","geometry":{"type":"Circle","coordinates":[1,1]}}')).toEqual({ kind: "geometry", feature: 1 });
    expect(problem('{"type":"FeatureCollection","features":[]}')).toEqual({ kind: "nothing" });
    expect(problem('<gpx><wpt lat="" lon="1"/></gpx>')).toEqual({ kind: "coordinate", feature: 1 });
    expect(problem('<gpx version="1.1"></gpx>')).toEqual({ kind: "nothing" });
    expect(problem("<kml><Placemark><Point><coordinates>1,95</coordinates></Point></Placemark></kml>")).toEqual({ kind: "latitude", feature: 1, value: 95 });
  });
});
