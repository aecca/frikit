import { useSyncExternalStore } from "react";

const noSubscription = () => () => {};

export function isMac() {
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
}

export function useMac() {
  return useSyncExternalStore(noSubscription, isMac, () => true);
}

function mainButtons() {
  return [...document.querySelectorAll<HTMLElement>("[data-main-action]")].filter((button) => button.getClientRects().length > 0);
}

function usable(button: HTMLElement) {
  return !button.matches(":disabled, [aria-disabled='true'], [data-disabled]");
}

export function mainAction() {
  return mainButtons().find(usable) ?? null;
}

export function mainActionLabel() {
  const button = mainButtons()[0];
  if (!button) return null;
  return (button.getAttribute("aria-label") ?? button.textContent ?? "").replace(/\s+/g, " ").trim() || null;
}

export function pressMainAction() {
  const button = mainAction();
  if (!button) return;
  button.dataset.pressing = "";
  window.setTimeout(() => delete button.dataset.pressing, 160);
  button.click();
}
