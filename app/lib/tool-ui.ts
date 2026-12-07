import type { ComponentType } from "react";
import type { Lang } from "~/lib/paths";
import type { ToolId } from "~/lib/types";

export type ToolUi = ComponentType<{ lang: Lang }>;

type ToolUiModule = { default: ToolUi };

const loaders = import.meta.glob<ToolUiModule>("../tools/*/ui.tsx");
const ready = new Map<ToolId, ToolUi>();

export function loadToolUi(id: ToolId): Promise<ToolUiModule> {
  const load = loaders[`../tools/${id}/ui.tsx`];
  if (!load) return Promise.reject(new Error(`Missing UI for tool ${id}`));
  return load().then((module) => {
    ready.set(id, module.default);
    return module;
  });
}

export function readyToolUi(id: ToolId) {
  return ready.get(id);
}

export function preloadToolUi(id: ToolId) {
  if (!ready.has(id)) void loadToolUi(id).catch(() => undefined);
}
