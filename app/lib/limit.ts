export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  run: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = Array.from({ length: items.length });
  let next = 0;
  let stopped = false;

  async function work(): Promise<void> {
    if (stopped || next >= items.length) return;
    const index = next;
    next += 1;
    try {
      results[index] = await run(items[index], index);
    } catch (error) {
      stopped = true;
      throw error;
    }
    return work();
  }

  const workers = Math.max(1, Math.min(Math.floor(limit), items.length));
  await Promise.all(Array.from({ length: workers }, () => work()));
  return results;
}
