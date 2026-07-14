/**
 * Canvas-generated billboard card textures: picture (or generated default
 * avatar) + name label, with border variants for hover / selected / drop-target.
 * No external asset fetches — avatars are drawn procedurally.
 */

import {
  CARD_BORDER_DEFAULT,
  CARD_BORDER_DROP_TARGET,
  CARD_BORDER_HOVER,
  CARD_BORDER_SELECTED,
  CARD_TEX_H,
  CARD_TEX_W,
} from './constants';

export interface CardState {
  hovered: boolean;
  selected: boolean;
  dropTarget: boolean;
}

const PICTURE_H = 256; // square picture area on a 256×320 canvas
const CORNER_RADIUS = 22;

function hashString(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return h >>> 0;
}

/** Deterministic avatar background color per character id. */
export function avatarColor(id: string): string {
  const hue = hashString(id) % 360;
  return `hsl(${hue}, 42%, 38%)`;
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '?';
  const second = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return (first + second).toUpperCase();
}

function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}

/** Cover-fit an image into the given rect. */
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (img.width - sw) / 2;
  const sy = (img.height - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/**
 * Redraws the full card into the canvas 2D context (assumed CARD_TEX_W×CARD_TEX_H).
 * `image` is the character's picture if loaded, otherwise a default avatar is
 * generated from the character id and name.
 */
export function drawCard(
  ctx: CanvasRenderingContext2D,
  characterId: string,
  name: string,
  image: HTMLImageElement | null,
  state: CardState,
): void {
  const w = CARD_TEX_W;
  const h = CARD_TEX_H;
  ctx.clearRect(0, 0, w, h);

  // Card body, clipped to rounded corners.
  ctx.save();
  roundedRectPath(ctx, 0, 0, w, h, CORNER_RADIUS);
  ctx.clip();

  // Picture area.
  if (image) {
    ctx.fillStyle = '#1b1f26';
    ctx.fillRect(0, 0, w, PICTURE_H);
    drawCover(ctx, image, 0, 0, w, PICTURE_H);
  } else {
    ctx.fillStyle = avatarColor(characterId);
    ctx.fillRect(0, 0, w, PICTURE_H);
    // Simple silhouette: head + shoulders.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.arc(w / 2, 104, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w / 2, 268, 100, Math.PI, Math.PI * 2);
    ctx.fill();
    // Initials on top.
    ctx.fillStyle = '#f1f3f4';
    ctx.font = '600 84px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials(name), w / 2, 134);
  }

  // Name label strip.
  ctx.fillStyle = '#1b1f26';
  ctx.fillRect(0, PICTURE_H, w, h - PICTURE_H);
  ctx.fillStyle = '#e8eaed';
  ctx.font = '600 32px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ellipsize(ctx, name, w - 24), w / 2, PICTURE_H + (h - PICTURE_H) / 2 + 2);
  ctx.restore();

  // Border on top; priority: drop target > selected > hover > default.
  let borderColor = CARD_BORDER_DEFAULT;
  let borderWidth = 5;
  if (state.dropTarget) {
    borderColor = CARD_BORDER_DROP_TARGET;
    borderWidth = 12;
  } else if (state.selected) {
    borderColor = CARD_BORDER_SELECTED;
    borderWidth = 10;
  } else if (state.hovered) {
    borderColor = CARD_BORDER_HOVER;
    borderWidth = 8;
  }
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = borderWidth;
  roundedRectPath(
    ctx,
    borderWidth / 2,
    borderWidth / 2,
    w - borderWidth,
    h - borderWidth,
    Math.max(4, CORNER_RADIUS - borderWidth / 2),
  );
  ctx.stroke();
}
