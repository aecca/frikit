import { useSyncExternalStore } from "react";
import { useLocation } from "react-router";

const noopSubscribe = () => () => undefined;

/**
 * Hydration-safe `?embed=1` detector for statically prerendered routes:
 * returns `false` on SSR and during initial hydration so markup matches the
 * prerendered HTML cleanly, then reads `?embed=1` immediately after mount.
 */
export function useEmbedMode(): boolean {
  const { search } = useLocation();
  const hydrated = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  return hydrated && new URLSearchParams(search).get("embed") === "1";
}
