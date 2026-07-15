import { describe, expect, it } from 'vitest';
import { effectiveGlowColor } from './glow';

const HEX6 = /^#[0-9a-f]{6}$/;

describe('effectiveGlowColor', () => {
  it('returns the explicit override when set', () => {
    expect(effectiveGlowColor({ id: 'c-1', glowColor: '#66ccff' })).toBe('#66ccff');
  });

  it('normalizes overrides to lowercase #rrggbb (short forms expanded, alpha dropped)', () => {
    expect(effectiveGlowColor({ id: 'c-1', glowColor: '#66CCFF' })).toBe('#66ccff');
    expect(effectiveGlowColor({ id: 'c-1', glowColor: '#abc' })).toBe('#aabbcc');
    expect(effectiveGlowColor({ id: 'c-1', glowColor: '#abcd' })).toBe('#aabbcc');
    expect(effectiveGlowColor({ id: 'c-1', glowColor: '#11223380' })).toBe('#112233');
  });

  it('derives a deterministic color from the id when no override is set', () => {
    const first = effectiveGlowColor({ id: 'c-stable' });
    const again = effectiveGlowColor({ id: 'c-stable' });
    expect(first).toBe(again);
    expect(first).toMatch(HEX6);
  });

  it('gives different ids different (stable) hues', () => {
    const colors = new Set(
      ['alice', 'bob', 'cara', 'dana', 'evan'].map((id) => effectiveGlowColor({ id })),
    );
    expect(colors.size).toBeGreaterThan(3); // distinct hues for typical ids
    for (const color of colors) expect(color).toMatch(HEX6);
  });

  it('the derived color changes when the override is cleared back to auto', () => {
    const auto = effectiveGlowColor({ id: 'c-1' });
    const custom = effectiveGlowColor({ id: 'c-1', glowColor: '#010203' });
    expect(custom).toBe('#010203');
    expect(effectiveGlowColor({ id: 'c-1' })).toBe(auto);
  });
});
