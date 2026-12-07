import { useState, useSyncExternalStore } from "react";

let hydrated = false;

export function markHydrated() {
  hydrated = true;
}

const subscribe = () => () => {};

export function useEntrance() {
  const hydrating = useSyncExternalStore(
    subscribe,
    () => false,
    () => true,
  );
  const [enters] = useState(() => hydrated && !hydrating);
  return enters;
}
