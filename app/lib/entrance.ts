import { useState } from "react";

let hydrated = false;

export function markHydrated() {
  hydrated = true;
}

export function useEntrance() {
  const [enters] = useState(() => hydrated);
  return enters;
}
