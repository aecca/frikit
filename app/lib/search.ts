export function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function queryWords(query: string) {
  return normalize(query).split(/\s+/).filter(Boolean);
}

export function matchesAll(search: string, words: string[]) {
  return words.every((word) => search.includes(word));
}
