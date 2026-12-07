export const themeIds = ["light", "dark", "paper", "blue"] as const;

export type ThemeId = (typeof themeIds)[number];

export function isThemeId(value: unknown): value is ThemeId {
  return themeIds.some((id) => id === value);
}

type Palette = {
  bg: string;
  fg: string;
  muted: string;
  line: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  accent: string;
  critical: string;
};

const palettes: Record<ThemeId, Palette> = {
  light: {
    bg: "#ffffff",
    fg: "#1f1f1f",
    muted: "#6e6e6e",
    line: "#1f1f1f",
    surface: "#f3f3f3",
    surfaceAlt: "#e8e8e8",
    border: "#8a8a8a",
    accent: "#5b7bd5",
    critical: "#e45756",
  },
  dark: {
    bg: "#18181b",
    fg: "#e4e4e7",
    muted: "#a1a1aa",
    line: "#d4d4d8",
    surface: "#27272a",
    surfaceAlt: "#202024",
    border: "#5c5c66",
    accent: "#7c9cf0",
    critical: "#f87171",
  },
  paper: {
    bg: "#fffcf0",
    fg: "#100f0f",
    muted: "#6f6e69",
    line: "#100f0f",
    surface: "#f2f0e5",
    surfaceAlt: "#e6e4d9",
    border: "#cecdc3",
    accent: "#205ea6",
    critical: "#af3029",
  },
  blue: {
    bg: "#ffffff",
    fg: "#0f2744",
    muted: "#4f6b8a",
    line: "#2b4c74",
    surface: "#e8f0fc",
    surfaceAlt: "#f3f7fd",
    border: "#8eb0de",
    accent: "#2563eb",
    critical: "#dc2626",
  },
};

export function themeVariables(id: ThemeId): Record<`--${string}`, string> {
  const palette = palettes[id];
  return {
    "--pele-bg": palette.bg,
    "--pele-fg": palette.fg,
    "--pele-muted": palette.muted,
    "--pele-line": palette.line,
    "--pele-surface": palette.surface,
    "--pele-surface-alt": palette.surfaceAlt,
    "--pele-border": palette.border,
    "--pele-accent": palette.accent,
    "--pele-critical": palette.critical,
  };
}

export function themeBackground(id: ThemeId) {
  return palettes[id].bg;
}
