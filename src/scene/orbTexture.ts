/**
 * Canvas-generated orb billboard textures (spec 005 US4): picture-less
 * characters render as a glowing sphere in their effective glow color with the
 * name on a legibility pill beneath it — no portrait frame. Mirrors
 * cardTexture.ts's state-in/canvas-out shape; the same CardState drives both
 * forms so hover/selected/drop-target read consistently across the scene.
 *
 * Geometry mapping: the interior pick disc (CircleGeometry, ORB_DISC_RADIUS)
 * inscribes this square texture — texture center (S/2, S/2) is the disc
 * center, texture radius S/2 the disc edge. Pixels outside the inscribed
 * circle are never rendered, so everything is laid out inside it.
 *
 * State rings are stroked at the disc silhouette (just inside the edge):
 *   - drop target: green ring (matches the card's drop border)
 *   - hovered: crisp 2-pass link ring — glow-colored bloom + bright white
 *     core — deliberately sharp against the soft halo (spec edge case: the
 *     ring must never read as part of the orb's ambient glow). The border
 *     ring mesh (nodes.ts) adds the outward flare band beyond the silhouette.
 *   - selected: amber ring (matches the card's selected border)
 * Priority mirrors the card: drop target > hovered > selected > none.
 */

import { CARD_BORDER_DROP_TARGET, CARD_BORDER_SELECTED, ORB_TEX_SIZE } from './constants';
import { ellipsize, type CardState } from './cardTexture';

/** Sphere visual center/radius (px): raised above center to make room for the name. */
const SPHERE_CY = 112;
const SPHERE_RADIUS = 56;
/** Soft halo gradient extent (px) around the sphere. */
const HALO_RADIUS = 88;
/** State ring radius (px): at the silhouette, just inside the pick-disc edge. */
const RING_RADIUS = 118;
/** Name pill (px): kept inside the inscribed circle, rounded corners included. */
const PILL_TOP = 180;
const PILL_HEIGHT = 38;
const NAME_MAX_WIDTH = 140;

/** "#rrggbb" → "rgba(r, g, b, alpha)" (effectiveGlowColor guarantees the form). */
function rgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Redraws the full orb into the canvas 2D context (assumed square,
 * ORB_TEX_SIZE×ORB_TEX_SIZE). `glowColor` is the character's effective glow
 * color; there is never a picture in orb form by definition (FR-007).
 */
export function drawOrb(
  ctx: CanvasRenderingContext2D,
  glowColor: string,
  name: string,
  state: CardState,
): void {
  const s = ORB_TEX_SIZE;
  const cx = s / 2;
  ctx.clearRect(0, 0, s, s);

  // Glowing sphere: white-hot core → glow color → soft transparent halo. A
  // radial gradient reads as a sphere at scene scale (research R4); the
  // additive glow sprite behind the billboard supplies the wider ambient halo.
  const gradient = ctx.createRadialGradient(cx, SPHERE_CY, 0, cx, SPHERE_CY, HALO_RADIUS);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  gradient.addColorStop(SPHERE_RADIUS / (2 * HALO_RADIUS), rgba(glowColor, 0.95));
  gradient.addColorStop(SPHERE_RADIUS / HALO_RADIUS, rgba(glowColor, 0.55));
  gradient.addColorStop(1, rgba(glowColor, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, s, s);

  // Name on a dark legibility pill so it stays readable over any glow color
  // and at maximum glow/star sizes (spec edge case; SC-005).
  ctx.font = '600 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = ellipsize(ctx, name, NAME_MAX_WIDTH);
  const pillWidth = Math.ceil(ctx.measureText(label).width) + 24;
  ctx.fillStyle = 'rgba(5, 6, 10, 0.62)';
  ctx.beginPath();
  ctx.roundRect(cx - pillWidth / 2, PILL_TOP, pillWidth, PILL_HEIGHT, PILL_HEIGHT / 2);
  ctx.fill();
  ctx.fillStyle = '#f1f3f4';
  ctx.fillText(label, cx, PILL_TOP + PILL_HEIGHT / 2 + 1);

  // State ring at the silhouette; priority mirrors the card border pass.
  ctx.save();
  if (state.dropTarget) {
    ctx.strokeStyle = CARD_BORDER_DROP_TARGET;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, s / 2, RING_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
  } else if (state.hovered) {
    // Crisp 2-pass link ring: glow-colored bloom, then a thin bright core —
    // sharp-edged against the soft radial halo (spec edge case).
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, s / 2, RING_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 3;
    ctx.stroke();
  } else if (state.selected) {
    ctx.strokeStyle = CARD_BORDER_SELECTED;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, s / 2, RING_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
