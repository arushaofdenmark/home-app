export const collator = new Intl.Collator(undefined, { sensitivity: 'base' });
// Sort by the first letter or digit, so names that start with an emoji or "(" don't jump to the top.
const sortKey = (n: string) => n.replace(/^[^\p{L}\p{N}]+/u, '') || n;
export function sortByName<T extends { name: string }>(list: T[]) {
  return list.map((r) => [sortKey(r.name), r] as const).sort((a, b) => collator.compare(a[0], b[0])).map(([, r]) => r);
}
