/**
 * Pure name-matching for the side panel's character search (spec 003,
 * "Character search & focus"). Kept DOM-free so it is unit-testable.
 *
 * Ranking: case-insensitive; prefix matches before substring matches;
 * alphabetical (locale-aware) within each rank; capped. In-memory scan over
 * the live character list — no index needed at any realistic map size, and
 * the cap keeps the dropdown cheap.
 */

export const SEARCH_RESULT_CAP = 8;

export function rankNameMatches<T extends { name: string }>(
  candidates: readonly T[],
  query: string,
  cap: number = SEARCH_RESULT_CAP,
): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const prefix: T[] = [];
  const substring: T[] = [];
  for (const candidate of candidates) {
    const name = candidate.name.toLowerCase();
    if (name.startsWith(q)) prefix.push(candidate);
    else if (name.includes(q)) substring.push(candidate);
  }
  const alphabetical = (a: T, b: T): number => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  prefix.sort(alphabetical);
  substring.sort(alphabetical);
  return [...prefix, ...substring].slice(0, cap);
}
