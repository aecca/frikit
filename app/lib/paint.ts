import { useEffect, useState } from "react";

export function afterPaint() {
  return new Promise<void>((resolve) => {
    if (document.hidden) resolve();
    else requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

export function paced(budget = 30) {
  let mark = performance.now();
  return async () => {
    if (performance.now() - mark < budget) return;
    await afterPaint();
    mark = performance.now();
  };
}

export function useSlow(active: boolean, delay = 300) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setSlow(true), delay);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [active, delay]);
  return active && slow;
}
