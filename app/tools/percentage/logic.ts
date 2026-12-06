export function percentOf(percent: number, total: number) {
  return (percent / 100) * total;
}

export function whatPercent(part: number, total: number) {
  return total === 0 ? null : (part / total) * 100;
}

export function percentChange(from: number, to: number) {
  return from === 0 ? null : ((to - from) / Math.abs(from)) * 100;
}
