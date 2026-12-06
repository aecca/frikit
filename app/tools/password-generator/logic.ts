import { type RandomInt, secureRandomInt, shuffle } from "~/lib/random";

export type CharacterSet = "upper" | "lower" | "digits" | "symbols";

export type PasswordOptions = { length: number; sets: readonly CharacterSet[]; avoidLookAlikes: boolean };

export type Strength = "weak" | "strong" | "veryStrong";

export const characterSets: CharacterSet[] = ["upper", "lower", "digits", "symbols"];

export const lengthRange = { min: 8, max: 64 };

const alphabets: Record<CharacterSet, string> = {
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lower: "abcdefghijklmnopqrstuvwxyz",
  digits: "0123456789",
  symbols: "!#$%&*+-=?@_",
};

const lookAlikes = new Set("Il1|O0o");

export function alphabet(set: CharacterSet, avoidLookAlikes: boolean) {
  const characters = alphabets[set];
  return avoidLookAlikes ? Array.from(characters).filter((character) => !lookAlikes.has(character)).join("") : characters;
}

function groupsOf(sets: readonly CharacterSet[], avoidLookAlikes: boolean) {
  const chosen = new Set(sets);
  return characterSets.filter((set) => chosen.has(set)).map((set) => alphabet(set, avoidLookAlikes));
}

export function generatePassword(
  { length, sets, avoidLookAlikes }: PasswordOptions,
  randomInt: RandomInt = secureRandomInt,
) {
  const groups = groupsOf(sets, avoidLookAlikes);
  if (groups.length === 0) return "";
  const pool = groups.join("");
  const characters = groups.map((group) => group[randomInt(group.length)]);
  while (characters.length < length) characters.push(pool[randomInt(pool.length)]);
  return shuffle(characters, randomInt).join("");
}

export function entropyBits({ length, sets, avoidLookAlikes }: PasswordOptions) {
  const size = groupsOf(sets, avoidLookAlikes).reduce((total, group) => total + group.length, 0);
  return size > 1 ? length * Math.log2(size) : 0;
}

export function strength(bits: number): Strength {
  if (bits >= 80) return "veryStrong";
  if (bits >= 60) return "strong";
  return "weak";
}
