import type { View } from "./country";
import { type FileKind, isKind } from "./file-kinds";
import { extensionOf } from "./files";
import type { Sample, SampleFiles } from "./types";

export const samplesFolder = "/ejemplos/";

const sampleTypes: Record<string, string> = {
  csv: "text/csv",
  heic: "image/heic",
  jpg: "image/jpeg",
  m4a: "audio/mp4",
  mp4: "video/mp4",
  pdf: "application/pdf",
  png: "image/png",
  svg: "image/svg+xml",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xml: "application/xml",
};

function isList(sample: Sample): sample is SampleFiles {
  return Array.isArray(sample);
}

export function sampleType(name: string) {
  return sampleTypes[extensionOf(name)] ?? "";
}

export function sampleNames(sample: Sample | undefined, view: View): SampleFiles {
  if (!sample) return [];
  if (isList(sample)) return sample;
  return (view === "any" || view === "other" ? undefined : sample[view]) ?? sample.any;
}

export function allSampleNames(sample: Sample | undefined): SampleFiles {
  if (!sample) return [];
  return isList(sample) ? sample : [...new Set(Object.values(sample).flatMap((names) => names ?? []))];
}

export function samplesFit(names: SampleFiles, kinds: readonly FileKind[] | undefined) {
  return !kinds || names.every((name) => kinds.some((kind) => isKind({ name, type: sampleType(name) }, kind)));
}

export async function openSample(names: SampleFiles) {
  return Promise.all(
    names.map(async (name) => {
      const response = await fetch(samplesFolder + name);
      if (!response.ok) throw new Error(`${name}: ${response.status}`);
      return new File([await response.blob()], name, { type: sampleType(name) });
    }),
  );
}
