import type { Messages } from "~/i18n/es";
import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { type Algorithm, algorithmNames, algorithms, compareDigest, hashText, isAlgorithm, readExpected } from "./logic";

export function agentTools(_lang: Lang, messages: Messages): AgentTool[] {
  const words = messages.tools["hash-generator"].verdicts;
  return [
    {
      name: "hash_text",
      description:
        "Calculates the MD5, SHA-1, SHA-256 and SHA-512 hashes of a text encoded as UTF-8, as lowercase hexadecimal. With expected, it also says whether that hash matches, picking the algorithm by its length. It only hashes text: to hash a file, ask the person to choose it in the page.",
      input: {
        type: "object",
        properties: {
          text: { type: "string", description: "The text to hash, exactly as it is, spaces and line breaks included." },
          algorithms: {
            type: "array",
            items: { enum: [...algorithms] },
            description: "Which hashes to return. Leave it out to get all four.",
          },
          expected: {
            type: "string",
            description: "A hash to compare with, in hexadecimal: 32 characters for MD5, 40 for SHA-1, 64 for SHA-256 or 128 for SHA-512.",
          },
        },
        required: ["text"],
      },
      readOnly: true,
      run: async (input) => {
        if (typeof input.text !== "string") return { error: "Pass the text to hash in text, as a string." };
        const asked = input.algorithms ?? algorithms;
        if (!Array.isArray(asked) || asked.length === 0 || !asked.every(isAlgorithm)) {
          return { error: "List one or more of md5, sha1, sha256 and sha512 in algorithms, or leave it out." };
        }
        if (input.expected !== undefined && typeof input.expected !== "string") {
          return { error: "Pass expected as a string of hexadecimal digits." };
        }
        const expected = readExpected(input.expected ?? "");
        if (expected.kind === "invalid") {
          return {
            error: "expected is not a hash: use the hexadecimal digits of an MD5 (32), SHA-1 (40), SHA-256 (64) or SHA-512 (128).",
          };
        }
        const wanted = new Set<unknown>(asked);
        const chosen: Algorithm[] = algorithms.filter(
          (algorithm) => wanted.has(algorithm) || (expected.kind === "hash" && expected.algorithm === algorithm),
        );
        const digests = await hashText(input.text, chosen);
        const verdict = compareDigest(expected, digests);
        if (!verdict) return digests;
        const matches = verdict.state === "match";
        return {
          ...digests,
          comparison: {
            algorithm: verdict.algorithm,
            matches,
            message: `${matches ? words.match : words.mismatch} ${algorithmNames[verdict.algorithm]}.`,
          },
        };
      },
    },
  ];
}
