export function threadCount(cores: number, isolated: boolean, limit = 16) {
  if (!isolated || !Number.isFinite(cores)) return 1;
  const usable = cores > 2 ? cores - 1 : cores;
  return Math.max(1, Math.min(limit, Math.floor(usable)));
}
