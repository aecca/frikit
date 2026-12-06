import { Timer } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "pomodoro-timer",
  category: "generators",
  icon: Timer,
  layout: "workspace",
  slug: {
    es: "pomodoro-y-cronometro",
    pt: "pomodoro-e-cronometro",
    en: "pomodoro-stopwatch-timer",
  },
};
