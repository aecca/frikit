import text from "../../skills/frikit/SKILL.md?raw";

export const skillsIndexPath = "/.well-known/agent-skills/index.json";

export const skill = {
  name: "frikit",
  text,
  path: "/.well-known/agent-skills/frikit/SKILL.md",
  description: /^description: (.+)$/m.exec(text)?.[1] ?? "",
};

export async function skillDigest() {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(skill.text));
  return `sha256:${Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}
