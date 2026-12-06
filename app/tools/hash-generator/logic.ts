import { createMD5, createSHA1, createSHA256, createSHA512, type IHasher, md5, sha1, sha256, sha512 } from "hash-wasm";

export const algorithms = ["md5", "sha1", "sha256", "sha512"] as const;

export type Algorithm = (typeof algorithms)[number];

export type Digests = Partial<Record<Algorithm, string>>;

export const algorithmNames: Record<Algorithm, string> = { md5: "MD5", sha1: "SHA-1", sha256: "SHA-256", sha512: "SHA-512" };

export const digestLengths: Record<Algorithm, number> = { md5: 32, sha1: 40, sha256: 64, sha512: 128 };

const chunkSize = 4 * 1024 * 1024;

const creators: Record<Algorithm, () => Promise<IHasher>> = {
  md5: createMD5,
  sha1: createSHA1,
  sha256: createSHA256,
  sha512: createSHA512,
};

const hashOnce: Record<Algorithm, (data: Uint8Array) => Promise<string>> = { md5, sha1, sha256, sha512 };

export function isAlgorithm(value: unknown): value is Algorithm {
  return algorithms.some((algorithm) => algorithm === value);
}

function readChunk(file: Blob, offset: number, size: number) {
  const reading = file.slice(offset, offset + size).arrayBuffer();
  reading.catch(() => undefined);
  return reading;
}

export async function hashBlob(
  file: Blob,
  chosen: readonly Algorithm[],
  onProgress: (done: number) => void = () => undefined,
  size = chunkSize,
) {
  const hashers = await Promise.all(chosen.map((algorithm) => creators[algorithm]()));
  for (const hasher of hashers) hasher.init();
  let next = file.size > 0 ? readChunk(file, 0, size) : undefined;
  for (let offset = 0; next; offset += size) {
    const bytes = new Uint8Array(await next);
    next = offset + size < file.size ? readChunk(file, offset + size, size) : undefined;
    for (const hasher of hashers) hasher.update(bytes);
    onProgress(offset + bytes.length);
  }
  const digests: Digests = {};
  chosen.forEach((algorithm, index) => {
    digests[algorithm] = hashers[index].digest("hex");
  });
  return digests;
}

export async function hashText(text: string, chosen: readonly Algorithm[] = algorithms) {
  const data = new TextEncoder().encode(text);
  const values = await Promise.all(chosen.map((algorithm) => hashOnce[algorithm](data)));
  const digests: Digests = {};
  chosen.forEach((algorithm, index) => {
    digests[algorithm] = values[index];
  });
  return digests;
}

export type Expected =
  | { kind: "empty" }
  | { kind: "hash"; hex: string; algorithm: Algorithm }
  | { kind: "invalid"; length: number | null };

function byLength(length: number) {
  return algorithms.find((algorithm) => digestLengths[algorithm] === length);
}

export function readExpected(text: string): Expected {
  const trimmed = text.trim();
  if (!trimmed) return { kind: "empty" };
  const joined = trimmed.replace(/[\s:]/g, "");
  if (/^(0x)?[0-9a-f]+$/i.test(joined)) {
    const hex = joined.replace(/^0x/i, "").toLowerCase();
    const algorithm = byLength(hex.length);
    return algorithm ? { kind: "hash", hex, algorithm } : { kind: "invalid", length: hex.length };
  }
  for (const [, run] of trimmed.matchAll(/(?<![0-9a-z])(?:0x)?([0-9a-f]+)(?![0-9a-z])/gi)) {
    const algorithm = byLength(run.length);
    if (algorithm) return { kind: "hash", hex: run.toLowerCase(), algorithm };
  }
  return { kind: "invalid", length: null };
}

export type Verdict = { algorithm: Algorithm; state: "match" | "mismatch" | "pending" };

export function compareDigest(expected: Expected, digests: Digests): Verdict | null {
  if (expected.kind !== "hash") return null;
  const digest = digests[expected.algorithm];
  if (digest === undefined) return { algorithm: expected.algorithm, state: "pending" };
  return { algorithm: expected.algorithm, state: digest === expected.hex ? "match" : "mismatch" };
}

export function workerGroups(chosen: readonly Algorithm[], cores: number) {
  const count = Math.max(1, Math.min(chosen.length, Math.floor(cores) - 1));
  const groups: Algorithm[][] = Array.from({ length: count }, () => []);
  chosen.forEach((algorithm, index) => groups[index % count].push(algorithm));
  return groups;
}
