import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { type CharacterSet, characterSets, entropyBits, generatePassword, lengthRange, strength } from "./logic";

const defaultLength = 16;

function isCharacterSet(value: unknown): value is CharacterSet {
  return characterSets.some((set) => set === value);
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "generate_password",
      description: `Generates a random password in the browser with a secure random source, like this page, with at least one character of each kind chosen. Returns password, strength (weak under 60 bits, strong from 60, veryStrong from 80) and entropyBits. With no options it makes a ${defaultLength}-character password with all four kinds of characters and no look-alikes. Each call makes a new password.`,
      input: {
        type: "object",
        properties: {
          length: {
            type: "integer",
            minimum: lengthRange.min,
            maximum: lengthRange.max,
            default: defaultLength,
            description: "How many characters the password has.",
          },
          characters: {
            type: "array",
            items: { type: "string", enum: characterSets },
            minItems: 1,
            uniqueItems: true,
            default: characterSets,
            description: "The kinds of characters to use: upper (A–Z), lower (a–z), digits (0–9) and symbols (! # $ % & * + - = ? @ _).",
          },
          avoidLookAlikes: {
            type: "boolean",
            default: true,
            description: "Leave out characters that are easy to confuse: I, l, 1, O, 0 and o.",
          },
        },
      },
      readOnly: true,
      run: (input) => {
        const length = input.length ?? defaultLength;
        if (typeof length !== "number" || !Number.isInteger(length) || length < lengthRange.min || length > lengthRange.max) {
          return { error: `Send length as a whole number from ${lengthRange.min} to ${lengthRange.max}, or leave it out for ${defaultLength}.` };
        }
        const sets = input.characters ?? characterSets;
        if (!Array.isArray(sets) || sets.length === 0 || !sets.every(isCharacterSet)) {
          return { error: "List one or more of upper, lower, digits and symbols in characters, or leave it out to use all four." };
        }
        const avoidLookAlikes = input.avoidLookAlikes ?? true;
        if (typeof avoidLookAlikes !== "boolean") return { error: "Set avoidLookAlikes to true or false, or leave it out." };
        const options = { length, sets, avoidLookAlikes };
        const bits = entropyBits(options);
        return { password: generatePassword(options), strength: strength(bits), entropyBits: Math.round(bits) };
      },
    },
  ];
}
