export type Side = "a" | "b";

function clamp(value: number, limit: number) {
  return Math.min(Math.max(value, 0), Math.max(limit, 0));
}

export function follow(anchors: readonly number[], position: number, from: Side, limit: number) {
  const count = anchors.length / 2;
  if (count === 0) return clamp(position, limit);
  const source = from === "a" ? 0 : 1;
  const target = 1 - source;
  const first = anchors[source];
  const last = anchors[(count - 1) * 2 + source];
  if (position <= first) return clamp(anchors[target] - (first - position), limit);
  if (position >= last) return clamp(anchors[(count - 1) * 2 + target] + (position - last), limit);
  let low = 0;
  let high = count - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (anchors[middle * 2 + source] <= position) low = middle;
    else high = middle - 1;
  }
  const x0 = anchors[low * 2 + source];
  const x1 = anchors[(low + 1) * 2 + source];
  const y0 = anchors[low * 2 + target];
  const y1 = anchors[(low + 1) * 2 + target];
  const share = x1 > x0 ? (position - x0) / (x1 - x0) : 0;
  return clamp(y0 + share * (y1 - y0), limit);
}
