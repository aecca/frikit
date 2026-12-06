import { describe, expect, it } from "vitest";
import { seededRandomInt as seeded } from "~/lib/random";
import {
  alphabet,
  type CharacterSet,
  characterSets,
  entropyBits,
  generatePassword,
  type PasswordOptions,
  strength,
} from "./logic";

const all: PasswordOptions = { length: 16, sets: characterSets, avoidLookAlikes: true };

function setOf(character: string): CharacterSet | undefined {
  return characterSets.find((set) => alphabet(set, false).includes(character));
}

describe("generatePassword", () => {
  it("has the chosen length", () => {
    for (const length of [8, 16, 33, 64]) {
      expect(generatePassword({ ...all, length })).toHaveLength(length);
      expect(generatePassword({ ...all, length, sets: ["digits"] })).toHaveLength(length);
    }
  });

  it("only uses the chosen sets", () => {
    expect(generatePassword({ ...all, length: 64, sets: ["digits"], avoidLookAlikes: false })).toMatch(/^[0-9]+$/);
    expect(generatePassword({ ...all, length: 64, sets: ["upper", "lower"] })).toMatch(/^[A-Za-z]+$/);
    expect(generatePassword({ ...all, length: 64, sets: ["symbols"] })).toMatch(/^[!#$%&*+\-=?@_]+$/);
  });

  it("leaves out characters that look alike", () => {
    expect(alphabet("upper", true)).not.toMatch(/[IO]/);
    expect(alphabet("lower", true)).not.toMatch(/[lo]/);
    expect(alphabet("digits", true)).toBe("23456789");
    const random = seeded(1);
    for (let round = 0; round < 300; round++) expect(generatePassword({ ...all, length: 64 }, random)).not.toMatch(/[Il1|O0o]/);
    expect(generatePassword({ ...all, length: 64, sets: ["digits"] })).toMatch(/^[2-9]+$/);
  });

  it("includes every chosen set, even in the shortest password", () => {
    const random = seeded(2);
    for (let round = 0; round < 500; round++) {
      const password = generatePassword({ ...all, length: 8 }, random);
      expect(new Set(Array.from(password, setOf))).toEqual(new Set(characterSets));
    }
  });

  it("returns nothing when no set is chosen", () => {
    expect(generatePassword({ ...all, sets: [] })).toBe("");
  });

  it("spreads characters evenly within each set and over every position", () => {
    const random = seeded(3);
    const counts = new Map<string, number>();
    let upperFirst = 0;
    let upperLast = 0;
    const rounds = 20000;
    for (let round = 0; round < rounds; round++) {
      const password = generatePassword(all, random);
      for (const character of password) counts.set(character, (counts.get(character) ?? 0) + 1);
      if (setOf(password[0]) === "upper") upperFirst++;
      if (setOf(password[password.length - 1]) === "upper") upperLast++;
    }
    for (const set of characterSets) {
      const values = Array.from(alphabet(set, true), (character) => counts.get(character) ?? 0);
      const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
      for (const value of values) expect(Math.abs(value - mean) / mean).toBeLessThan(0.08);
    }
    const upperShare = (1 + 12 * (24 / 68)) / 16;
    expect(Math.abs(upperFirst / rounds - upperShare)).toBeLessThan(0.02);
    expect(Math.abs(upperLast / rounds - upperShare)).toBeLessThan(0.02);
  });

  it("works with the browser's secure random source", () => {
    const passwords = new Set(Array.from({ length: 50 }, () => generatePassword(all)));
    expect(passwords.size).toBe(50);
  });
});

describe("strength", () => {
  it("measures the entropy of the chosen options", () => {
    expect(entropyBits(all)).toBeCloseTo(16 * Math.log2(68));
    expect(entropyBits({ ...all, avoidLookAlikes: false })).toBeCloseTo(16 * Math.log2(74));
    expect(entropyBits({ ...all, sets: ["digits"] })).toBeCloseTo(16 * 3);
  });

  it("names the strength in plain words", () => {
    expect(strength(entropyBits({ ...all, length: 8 }))).toBe("weak");
    expect(strength(entropyBits({ ...all, length: 10 }))).toBe("strong");
    expect(strength(entropyBits({ ...all, length: 12 }))).toBe("strong");
    expect(strength(entropyBits(all))).toBe("veryStrong");
    expect(strength(entropyBits({ ...all, length: 64, sets: ["digits"] }))).toBe("veryStrong");
    expect(strength(entropyBits({ ...all, sets: ["digits"] }))).toBe("weak");
    expect([59.9, 60, 79.9, 80].map(strength)).toEqual(["weak", "strong", "strong", "veryStrong"]);
  });
});
