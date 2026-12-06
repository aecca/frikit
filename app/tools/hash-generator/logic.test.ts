import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  algorithms,
  compareDigest,
  digestLengths,
  type Digests,
  hashBlob,
  hashText,
  isAlgorithm,
  readExpected,
  workerGroups,
} from "./logic";

const nodeNames = { md5: "md5", sha1: "sha1", sha256: "sha256", sha512: "sha512" } as const;

function reference(data: string | Uint8Array) {
  return Object.fromEntries(algorithms.map((algorithm) => [algorithm, createHash(nodeNames[algorithm]).update(data).digest("hex")]));
}

function noise(length: number, seed: number) {
  const bytes = new Uint8Array(length);
  let state = seed;
  for (let index = 0; index < length; index++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    bytes[index] = state >>> 24;
  }
  return bytes;
}

describe("hashText", () => {
  it("gives the published digests of the empty string and of abc", async () => {
    expect(await hashText("")).toEqual({
      md5: "d41d8cd98f00b204e9800998ecf8427e",
      sha1: "da39a3ee5e6b4b0d3255bfef95601890afd80709",
      sha256: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      sha512:
        "cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e",
    });
    expect(await hashText("abc")).toEqual({
      md5: "900150983cd24fb0d6963f7d28e17f72",
      sha1: "a9993e364706816aba3e25717850c26c9cd0d89d",
      sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
      sha512:
        "ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f",
    });
  });

  it("hashes text as UTF-8, line breaks and accents included", async () => {
    for (const text of ["ñandú", "Ação\n", "línea 1\r\nlínea 2", "emoji 🦙", " espacios "]) {
      expect(await hashText(text)).toEqual(reference(text));
    }
  });

  it("returns only the algorithms asked for", async () => {
    expect(await hashText("abc", ["sha256"])).toEqual({
      sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    });
  });

  it("gives digests of the right length", async () => {
    const digests = await hashText("frikit");
    for (const algorithm of algorithms) expect(digests[algorithm]).toMatch(new RegExp(`^[0-9a-f]{${digestLengths[algorithm]}}$`));
  });
});

describe("hashBlob", () => {
  it("hashes a file in chunks to the same digests as all at once", async () => {
    const data = noise(10_007, 7);
    for (const size of [1, 64, 1000, 4096, 10_007, 20_000]) {
      expect(await hashBlob(new Blob([data]), algorithms, undefined, size)).toEqual(reference(data));
    }
  });

  it("handles files larger than one default chunk", async () => {
    const data = noise(9 * 1024 * 1024 + 123, 11);
    expect(await hashBlob(new Blob([data]), algorithms)).toEqual(reference(data));
  });

  it("hashes an empty file", async () => {
    expect(await hashBlob(new Blob([]), algorithms)).toEqual(reference(""));
  });

  it("reports progress after every chunk, ending at the file size", async () => {
    const seen: number[] = [];
    await hashBlob(new Blob([noise(2500, 3)]), ["md5"], (done) => seen.push(done), 1000);
    expect(seen).toEqual([1000, 2000, 2500]);
  });

  it("fails when the file cannot be read", async () => {
    const broken = new Blob(["abc"]);
    broken.slice = () => ({ arrayBuffer: () => Promise.reject(new Error("gone")) }) as unknown as Blob;
    await expect(hashBlob(broken, ["md5"])).rejects.toThrow("gone");
  });
});

describe("readExpected", () => {
  const sha256 = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

  it("tells the algorithm by length", () => {
    expect(readExpected("900150983cd24fb0d6963f7d28e17f72")).toEqual({
      kind: "hash",
      hex: "900150983cd24fb0d6963f7d28e17f72",
      algorithm: "md5",
    });
    expect(readExpected("a9993e364706816aba3e25717850c26c9cd0d89d")).toMatchObject({ algorithm: "sha1" });
    expect(readExpected(sha256)).toMatchObject({ algorithm: "sha256" });
    expect(readExpected("a".repeat(128))).toMatchObject({ algorithm: "sha512" });
  });

  it("accepts uppercase, spaces, colons and a 0x prefix", () => {
    const expected = { kind: "hash", hex: sha256, algorithm: "sha256" };
    expect(readExpected(sha256.toUpperCase())).toEqual(expected);
    expect(readExpected(`  ${sha256}\n`)).toEqual(expected);
    expect(readExpected(sha256.match(/../g)?.join(" ") ?? "")).toEqual(expected);
    expect(readExpected(sha256.toUpperCase().match(/../g)?.join(":") ?? "")).toEqual(expected);
    expect(readExpected(`0x${sha256}`)).toEqual(expected);
  });

  it("finds the hash in checksum lines", () => {
    const expected = { kind: "hash", hex: sha256, algorithm: "sha256" };
    expect(readExpected(`${sha256}  ubuntu-24.04-desktop-amd64.iso`)).toEqual(expected);
    expect(readExpected(`${sha256} *setup.exe`)).toEqual(expected);
    expect(readExpected(`SHA256 (frikit.zip) = ${sha256}`)).toEqual(expected);
    expect(readExpected(`SHA-256: ${sha256}`)).toEqual(expected);
    expect(readExpected(`sha256:${sha256}`)).toEqual(expected);
  });

  it("rejects text that is not a hash, saying how long it is", () => {
    expect(readExpected("")).toEqual({ kind: "empty" });
    expect(readExpected("   ")).toEqual({ kind: "empty" });
    expect(readExpected(sha256.slice(1))).toEqual({ kind: "invalid", length: 63 });
    expect(readExpected("abc")).toEqual({ kind: "invalid", length: 3 });
    expect(readExpected("no es un hash")).toEqual({ kind: "invalid", length: null });
    expect(readExpected(`${sha256}zz`)).toEqual({ kind: "invalid", length: null });
  });
});

describe("compareDigest", () => {
  const digests: Digests = { md5: "900150983cd24fb0d6963f7d28e17f72" };

  it("says whether the digest of the same algorithm matches", () => {
    expect(compareDigest(readExpected("900150983CD24FB0D6963F7D28E17F72"), digests)).toEqual({ algorithm: "md5", state: "match" });
    expect(compareDigest(readExpected("900150983cd24fb0d6963f7d28e17f73"), digests)).toEqual({
      algorithm: "md5",
      state: "mismatch",
    });
  });

  it("waits while that digest is not ready, and says nothing without a hash", () => {
    expect(compareDigest(readExpected("a".repeat(64)), digests)).toEqual({ algorithm: "sha256", state: "pending" });
    expect(compareDigest(readExpected(""), digests)).toBeNull();
    expect(compareDigest(readExpected("xyz"), digests)).toBeNull();
  });
});

describe("workerGroups", () => {
  it("gives each algorithm its own worker when there are cores to spare", () => {
    expect(workerGroups(algorithms, 18)).toEqual([["md5"], ["sha1"], ["sha256"], ["sha512"]]);
    expect(workerGroups(algorithms, 5)).toEqual([["md5"], ["sha1"], ["sha256"], ["sha512"]]);
  });

  it("shares workers on small devices, leaving SHA-256 alone when it can", () => {
    expect(workerGroups(algorithms, 4)).toEqual([["md5", "sha512"], ["sha1"], ["sha256"]]);
    expect(workerGroups(algorithms, 2)).toEqual([["md5", "sha1", "sha256", "sha512"]]);
    expect(workerGroups(algorithms, 1)).toEqual([["md5", "sha1", "sha256", "sha512"]]);
    expect(workerGroups(algorithms, 0)).toEqual([["md5", "sha1", "sha256", "sha512"]]);
  });
});

describe("isAlgorithm", () => {
  it("knows the four algorithms", () => {
    for (const algorithm of algorithms) expect(isAlgorithm(algorithm)).toBe(true);
    expect(isAlgorithm("sha384")).toBe(false);
    expect(isAlgorithm(undefined)).toBe(false);
  });
});
