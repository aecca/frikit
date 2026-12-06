import type { AgentTool } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import { contrast, formatColor, parseColor } from "./logic";

const accepted = "a HEX like #0f766e or #0f766e80, rgb(15, 118, 110), hsl(175.3, 77.4%, 26.1%) or oklch(51.09% 0.0861 186.39), in old or new CSS syntax";

function read(input: Record<string, unknown>, name: string) {
  const value = input[name];
  const color = typeof value === "string" ? parseColor(value) : null;
  return color ?? { error: `Send ${name} as ${accepted}. Color names like red aren't read.` };
}

export function agentTools(_lang: Lang): AgentTool[] {
  return [
    {
      name: "convert_color",
      description: `Converts a color between HEX, RGB, HSL and OKLCH. It reads ${accepted}. Returns hex, rgb, hsl and oklch as CSS text, alpha from 0 to 1, and inGamut: false when an OKLCH color is outside sRGB, in which case hex, rgb and hsl are the closest sRGB color.`,
      input: {
        type: "object",
        properties: { color: { type: "string", description: "The color to convert, such as #0f766e or rgb(15 118 110 / 50%)." } },
        required: ["color"],
      },
      readOnly: true,
      run: (input) => {
        const color = read(input, "color");
        if ("error" in color) return color;
        return { ...formatColor(color), alpha: Number(color.alpha.toFixed(3)), inGamut: color.inGamut };
      },
    },
    {
      name: "check_contrast",
      description: `Checks the WCAG 2 contrast between a text color and a background color, in any format convert_color reads. Returns ratio (like 4.54, never rounded up) and whether it passes AA and AAA for normal text and for large text (at least 24 px, or 18.66 px bold). A transparent text color is laid over the background, and a transparent background over white.`,
      input: {
        type: "object",
        properties: {
          foreground: { type: "string", description: "The text color." },
          background: { type: "string", description: "The background color." },
        },
        required: ["foreground", "background"],
      },
      readOnly: true,
      run: (input) => {
        const foreground = read(input, "foreground");
        if ("error" in foreground) return foreground;
        const background = read(input, "background");
        if ("error" in background) return background;
        const result = contrast(foreground, background);
        return {
          ratio: result.ratio,
          aa: { normalText: result.aa.normal, largeText: result.aa.large },
          aaa: { normalText: result.aaa.normal, largeText: result.aaa.large },
        };
      },
    },
  ];
}
