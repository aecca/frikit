import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { claimTime, decodeJwt, validity } from "./logic";

const problems = {
  parts: "This isn't a JWT: a token has three parts separated by dots. Pass the whole token.",
  encrypted: "This token is encrypted (JWE) and can't be read without its key.",
  base64: "is damaged: it isn't valid Base64URL. Check that the token was copied whole.",
  json: "isn't a JSON object.",
};

function isoOf(time: number | null) {
  return time === null ? null : new Date(time).toISOString();
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "decode_jwt",
      description:
        "Decodes a JSON Web Token (JWS) in this browser without sending it anywhere and without verifying its signature, so the result shows what the token claims, not that it is genuine. Accepts a Bearer prefix. Returns { header, payload, signed, expired, not_yet_valid, expires_at, issued_at, not_before }, with the times as ISO dates in UTC and expired or not_yet_valid null when the token has no exp or nbf.",
      input: {
        type: "object",
        properties: { token: { type: "string", description: "The token, such as eyJhbGciOi..." } },
        required: ["token"],
      },
      readOnly: true,
      run: (input) => {
        if (typeof input.token !== "string" || !input.token.trim()) return { error: "Pass the token in token, as a string." };
        const jwt = decodeJwt(input.token);
        if (!jwt.ok) {
          if (jwt.problem === "parts" || jwt.problem === "encrypted") return { error: problems[jwt.problem] };
          return { error: `The ${jwt.section} ${problems[jwt.problem]}` };
        }
        const payload = jwt.payload.data;
        const now = Date.now();
        const state = validity(payload, now);
        return {
          header: jwt.header.data,
          payload,
          signed: jwt.signed,
          expired: claimTime(payload, "exp") === null ? null : state === "expired",
          not_yet_valid: claimTime(payload, "nbf") === null ? null : state === "early",
          expires_at: isoOf(claimTime(payload, "exp")),
          issued_at: isoOf(claimTime(payload, "iat")),
          not_before: isoOf(claimTime(payload, "nbf")),
        };
      },
    },
  ];
}
