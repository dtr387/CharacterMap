/** Shared scene-layer constants (world units unless noted). */

/** Billboard card size. */
export const CARD_WIDTH = 1.6;
export const CARD_HEIGHT = 2.0;

/** Card texture resolution (px). */
export const CARD_TEX_W = 256;
export const CARD_TEX_H = 320;

/** Link handle ring, positioned at the card's right edge. */
export const HANDLE_RING_INNER = 0.1;
export const HANDLE_RING_OUTER = 0.2;
/** Invisible, larger raycast target behind the ring. */
export const HANDLE_HIT_RADIUS = 0.34;
export const HANDLE_OFFSET_X = CARD_WIDTH / 2 + 0.16;

/** Mouse-down travel below this (px) is a click, not a drag (spec, Interactions). */
export const CLICK_DRAG_THRESHOLD_PX = 4;

/**
 * Two sub-threshold clicks within this window (and radius) are a double-click.
 * The empty-space clear-selection is deferred by the same window so a
 * double-click (create character) never also clears the selection.
 */
export const DOUBLE_CLICK_MS = 350;
export const DOUBLE_CLICK_RADIUS_PX = 6;

/** Gap between a node center and the ends of its link lines. */
export const LINK_END_GAP = 0.95;

/** Lateral spacing between parallel links of the same pair (at curve midpoint). */
export const ARC_SPACING = 0.45;

/** Samples per link curve. */
export const CURVE_SEGMENTS = 32;

/** Radius of the invisible tube used as generous link hit target / hover glow. */
export const LINK_TUBE_RADIUS = 0.14;

export const ARROW_LENGTH = 0.3;
export const ARROW_RADIUS = 0.09;

/** Palette. */
export const COLOR_BACKGROUND = 0x14171c;
export const COLOR_HANDLE = 0x8ab4ff;
export const COLOR_RUBBER_BAND = 0x8ab4ff;
export const CARD_BORDER_DEFAULT = '#3a4150';
export const CARD_BORDER_HOVER = '#8ab4ff';
export const CARD_BORDER_SELECTED = '#ffc857';
export const CARD_BORDER_DROP_TARGET = '#66bb6a';
