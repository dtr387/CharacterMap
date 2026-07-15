/**
 * Effective glow color rule (spec 002): the single shared place where a
 * character's star color is decided. Explicit `glowColor` wins; otherwise a
 * deterministic, pleasant hue is derived from the character id, so default
 * colors are stable across sessions and reloads. Scene and UI both consume
 * this — the derivation must not be duplicated anywhere else.
 *
 * Pure TypeScript (no Three.js / React / DOM), like the rest of src/model.
 */

import type { Character } from './types';

/** Documented ranges for the spec-002 size fields (validated by MapDocument). */
export const GLOW_SIZE_MIN = 0.25;
export const GLOW_SIZE_MAX = 3;
export const STAR_SIZE_MIN = 0.5;
export const STAR_SIZE_MAX = 2.5;
export const GLOW_SIZE_DEFAULT = 1;
export const STAR_SIZE_DEFAULT = 1;

/** djb2 string hash, stable across sessions (no randomness, no Date). */
function hashString(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return h >>> 0;
}

function channelToHex(value: number): string {
  return Math.round(value * 255)
    .toString(16)
    .padStart(2, '0');
}

/** hsl (h in degrees, s/l in [0,1]) → "#rrggbb". */
function hslToHex(h: number, s: number, l: number): string {
  const f = (n: number): number => {
    const k = (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return `#${channelToHex(f(0))}${channelToHex(f(8))}${channelToHex(f(4))}`;
}

/**
 * Normalize any CSS hex form the save-file validation accepts (#rgb, #rgba,
 * #rrggbb, #rrggbbaa) to lowercase "#rrggbb" (alpha dropped) — the form the
 * native color input requires and Three.js parses.
 */
function normalizeHex(hex: string): string {
  let body = hex.slice(1);
  if (body.length <= 4) {
    body = [...body].map((c) => c + c).join('');
  }
  return `#${body.slice(0, 6).toLowerCase()}`;
}

/**
 * The character's effective glow color as "#rrggbb": the explicit override if
 * set, else a deterministic hue from the id. The default avatar tint uses the
 * same color so a character's star and avatar read as one identity (AC6).
 */
export function effectiveGlowColor(character: Pick<Character, 'id' | 'glowColor'>): string {
  if (character.glowColor !== undefined) return normalizeHex(character.glowColor);
  const hue = hashString(character.id) % 360;
  return hslToHex(hue, 0.62, 0.56);
}
