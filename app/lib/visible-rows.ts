import { useEffect, useRef, useState } from "react";

export function useVisibleRows<Element extends HTMLElement>(count: number, rowHeight: number, overscan = 24) {
  const ref = useRef<Element>(null);
  const [range, setRange] = useState({ first: 0, size: 48 });

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () => {
      const first = Math.floor(node.scrollTop / rowHeight);
      const size = Math.ceil(node.clientHeight / rowHeight) + 1;
      setRange((current) => (current.first === first && current.size === size ? current : { first, size }));
    };
    measure();
    node.addEventListener("scroll", measure, { passive: true });
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      node.removeEventListener("scroll", measure);
      observer.disconnect();
    };
  }, [rowHeight]);

  const start = Math.min(Math.max(0, range.first - overscan), Math.max(0, count - range.size - overscan));
  const end = Math.min(count, range.first + range.size + overscan);
  return { ref, start, end, before: start * rowHeight, after: Math.max(0, count - end) * rowHeight };
}
