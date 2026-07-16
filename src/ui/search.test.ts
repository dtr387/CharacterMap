import { describe, expect, it } from 'vitest';
import { rankNameMatches, SEARCH_RESULT_CAP } from './search';

const named = (...names: string[]) => names.map((name) => ({ name }));

describe('rankNameMatches', () => {
  it('returns nothing for an empty or whitespace-only query', () => {
    const pool = named('Alice', 'Bob');
    expect(rankNameMatches(pool, '')).toEqual([]);
    expect(rankNameMatches(pool, '   ')).toEqual([]);
  });

  it('matches case-insensitively from the first character', () => {
    const pool = named('Alice', 'bob', 'Cara');
    expect(rankNameMatches(pool, 'B').map((c) => c.name)).toEqual(['bob']);
    expect(rankNameMatches(pool, 'a').map((c) => c.name)).toEqual(['Alice', 'Cara']);
  });

  it('ranks prefix matches before substring matches, alphabetical within rank', () => {
    const pool = named('Braxton', 'Abram', 'Bram', 'Zebra', 'Umbra');
    // "bra": prefix → Bram, Braxton; substring → Abram, Umbra, Zebra.
    expect(rankNameMatches(pool, 'bra').map((c) => c.name)).toEqual([
      'Bram',
      'Braxton',
      'Abram',
      'Umbra',
      'Zebra',
    ]);
  });

  it('excludes names that do not contain the query at all', () => {
    const pool = named('Alice', 'Bob');
    expect(rankNameMatches(pool, 'zz')).toEqual([]);
  });

  it('caps the result list', () => {
    const pool = named(...Array.from({ length: 20 }, (_, i) => `Aa${i}`));
    expect(rankNameMatches(pool, 'a')).toHaveLength(SEARCH_RESULT_CAP);
    expect(rankNameMatches(pool, 'a', 3)).toHaveLength(3);
  });

  it('trims the query before matching', () => {
    const pool = named('Alice');
    expect(rankNameMatches(pool, '  ali ').map((c) => c.name)).toEqual(['Alice']);
  });
});
