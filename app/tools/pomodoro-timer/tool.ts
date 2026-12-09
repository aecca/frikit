import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "pomodoro-timer",
  category: "generators",
  icon: "timer",
  layout: "workspace",
  slug: {
    es: "pomodoro-y-cronometro",
    pt: "pomodoro-e-cronometro",
    en: "pomodoro-stopwatch-timer",
  },
  internet: "first-use",
} satisfies ToolInfo;
