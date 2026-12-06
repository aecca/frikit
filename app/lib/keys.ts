export function keyed<Item>(items: readonly Item[], name: (item: Item) => string) {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const base = name(item);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return { key: `${base}-${count}`, item };
  });
}
