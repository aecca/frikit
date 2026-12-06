import { describe, expect, it } from "vitest";
import {
  countRange,
  createUuidV7,
  fileName,
  formatUuid,
  generateUuids,
  isCount,
  type RandomBytes,
  uuidFile,
  uuidV4,
} from "./logic";

const v4Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const v7Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function bytesOf(hex: string) {
  return Uint8Array.from(hex.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
}

function fixed(byte: number): RandomBytes {
  return (length) => new Uint8Array(length).fill(byte);
}

function timeOf(uuid: string) {
  return Number.parseInt(uuid.replaceAll("-", "").slice(0, 12), 16);
}

function counterOf(uuid: string) {
  return Number.parseInt(uuid.replaceAll("-", "").slice(13, 16), 16);
}

function isSorted(list: string[]) {
  return list.every((uuid, index) => index === 0 || list[index - 1] < uuid);
}

describe("uuidV4", () => {
  it("matches the example in RFC 9562", () => {
    expect(uuidV4(() => bytesOf("919108f752d133205bacf847db4148a8"))).toBe("919108f7-52d1-4320-9bac-f847db4148a8");
  });

  it("always sets the version and the variant", () => {
    expect(uuidV4(fixed(0xff))).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    expect(uuidV4(fixed(0))).toBe("00000000-0000-4000-8000-000000000000");
  });

  it("uses the browser's secure random source", () => {
    const list = Array.from({ length: 2000 }, () => uuidV4());
    for (const uuid of list) expect(uuid).toMatch(v4Pattern);
    expect(new Set(list).size).toBe(list.length);
  });
});

describe("createUuidV7", () => {
  it("lays out the time, version, counter, variant and random bits as RFC 9562 says", () => {
    const queue = [bytesOf("0cc3"), bytesOf("000000000000000018c4dc0c0c07398f")];
    const next = createUuidV7(
      () => 1645557742000,
      () => queue.shift() ?? new Uint8Array(),
    );
    expect(next()).toBe("017f22e2-79b0-74c3-98c4-dc0c0c07398f");
  });

  it("starts each millisecond with a counter that leaves room to count up", () => {
    let time = 1_700_000_000_000;
    const next = createUuidV7(() => time++, fixed(0xff));
    for (let round = 0; round < 5; round++) expect(counterOf(next())).toBe(0x7ff);
  });

  it("keeps UUIDs made in the same millisecond in order", () => {
    const next = createUuidV7(() => 1_700_000_000_000, fixed(0x00));
    const list = Array.from({ length: 1000 }, next);
    expect(isSorted(list)).toBe(true);
    expect(list.map(counterOf).slice(0, 3)).toEqual([0, 1, 2]);
    for (const uuid of list) {
      expect(uuid).toMatch(v7Pattern);
      expect(timeOf(uuid)).toBe(1_700_000_000_000);
    }
  });

  it("moves to the next millisecond when the counter runs out", () => {
    const next = createUuidV7(() => 1_700_000_000_000, fixed(0xff));
    const list = Array.from({ length: 0x1000 - 0x7ff + 2 }, next);
    expect(isSorted(list)).toBe(true);
    expect(counterOf(list[0x1000 - 0x7ff - 1])).toBe(0xfff);
    expect(timeOf(list.at(-2) ?? "")).toBe(1_700_000_000_001);
    expect(counterOf(list.at(-2) ?? "")).toBe(0x7ff);
  });

  it("stays in order when the clock goes back", () => {
    const times = [5000, 4000, 4000, 6000];
    const next = createUuidV7(() => times.shift() ?? 0, fixed(0x10));
    const list = Array.from({ length: 4 }, next);
    expect(isSorted(list)).toBe(true);
    expect(list.map(timeOf)).toEqual([5000, 5000, 5000, 6000]);
  });

  it("uses the real clock and random source by default", () => {
    const before = Date.now();
    const list = generateUuids("v7", 1000);
    const after = Date.now();
    expect(isSorted(list)).toBe(true);
    for (const uuid of list) {
      expect(uuid).toMatch(v7Pattern);
      expect(timeOf(uuid)).toBeGreaterThanOrEqual(before);
      expect(timeOf(uuid)).toBeLessThanOrEqual(after + 1);
    }
    expect(isSorted([...list, ...generateUuids("v7", 10)])).toBe(true);
  });
});

describe("generateUuids", () => {
  it("makes as many as asked, of the chosen version", () => {
    expect(generateUuids("v4", 1)).toHaveLength(1);
    const list = generateUuids("v4", countRange.max);
    expect(list).toHaveLength(1000);
    for (const uuid of list) expect(uuid).toMatch(v4Pattern);
    expect(new Set(list).size).toBe(1000);
  });
});

describe("formatUuid", () => {
  const uuid = "017f22e2-79b0-7cc3-98c4-dc0c0c07398f";

  it("can drop the hyphens and use uppercase", () => {
    expect(formatUuid(uuid, { uppercase: false, hyphens: true })).toBe(uuid);
    expect(formatUuid(uuid, { uppercase: true, hyphens: true })).toBe("017F22E2-79B0-7CC3-98C4-DC0C0C07398F");
    expect(formatUuid(uuid, { uppercase: false, hyphens: false })).toBe("017f22e279b07cc398c4dc0c0c07398f");
    expect(formatUuid(uuid, { uppercase: true, hyphens: false })).toBe("017F22E279B07CC398C4DC0C0C07398F");
  });
});

describe("isCount", () => {
  it("accepts whole numbers from 1 to 1000", () => {
    for (const value of [1, 2, 999, 1000]) expect(isCount(value)).toBe(true);
    for (const value of [0, -1, 1001, 1.5, Number.NaN, Number.POSITIVE_INFINITY, null]) expect(isCount(value)).toBe(false);
  });
});

describe("uuidFile", () => {
  it("puts one UUID per line, ending with a line break", async () => {
    const file = uuidFile(["a", "b"]);
    expect(file.type).toBe("text/plain");
    expect(await file.text()).toBe("a\nb\n");
    expect(fileName("v4")).toBe("uuid-v4.txt");
    expect(fileName("v7")).toBe("uuid-v7.txt");
  });
});
