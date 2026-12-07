import type { MouseEvent } from "react";

let named: HTMLElement | null = null;

export function growIntoTool(event: MouseEvent<HTMLElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (named && named !== event.currentTarget) named.style.viewTransitionName = "";
  named = event.currentTarget;
  named.style.viewTransitionName = "tool";
  document.documentElement.dataset.grow = "";
}

export function settleGrow() {
  named = null;
  delete document.documentElement.dataset.grow;
}
