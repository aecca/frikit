import { useState } from "react";
import { useBrowserValue } from "./browser";

export type RandomInt = (max: number) => number;

export function randomIntFrom(fill: (values: Uint32Array<ArrayBuffer>) => void): RandomInt {
  const value = new Uint32Array(1);
  return (max) => {
    const limit = 2 ** 32 - (2 ** 32 % max);
    for (;;) {
      fill(value);
      if (value[0] < limit) return value[0] % max;
    }
  };
}

export const secureRandomInt = randomIntFrom((values) => crypto.getRandomValues(values));

export function seededRandomInt(seed: number) {
  let state = seed;
  return randomIntFrom((values) => {
    for (let index = 0; index < values.length; index++) {
      state = (state + 0x6d2b79f5) | 0;
      let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
      mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed);
      values[index] = (mixed ^ (mixed >>> 14)) >>> 0;
    }
  });
}

export function useRandomValue<Value>(make: () => Value, beforeHydration: Value) {
  const [read] = useState(() => {
    let made: { value: Value } | undefined;
    return () => (made ??= { value: make() }).value;
  });
  return useBrowserValue(read, beforeHydration);
}

export function shuffle<T>(items: readonly T[], randomInt: RandomInt = secureRandomInt) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
