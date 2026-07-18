/** Shared scene-layer constants (world units unless noted). */

/** Billboard card size. */
export const CARD_WIDTH = 1.6;
export const CARD_HEIGHT = 2.0;

/** Card texture resolution (px). */
export const CARD_TEX_W = 256;
export const CARD_TEX_H = 320;

/**
 * Border link zone (spec 003; doubled by spec 005 US1/FR-001): a frame-shaped
 * raycast target that straddles the card's edge — drags starting there draw
 * links. Extents are in local units at starSize 1 (outward beyond the edge /
 * inward into the card). Since spec 005 the frame mesh is also the visible
 * hover flare, so the flare and the pointer target coincide by construction
 * (SC-002).
 */
export const BORDER_ZONE_OUT = 0.28;
export const BORDER_ZONE_IN = 0.36;
/**
 * Floor on the zone's world-space total thickness so small stars keep a
 * comfortable link zone (≥12px effective at typical zoom; spec 003 AC1,
 * doubled by spec 005 FR-001). At starSize < 1 the local frame is thickened
 * to hold this world minimum.
 */
export const BORDER_MIN_WORLD_THICKNESS = 0.64;

/**
 * Hover-flare rendering on the border frame mesh (spec 005 US1): additive
 * glow-colored band, brightest at its inner edge (meeting the card's canvas
 * border pass) and dimming outward — but never to zero, so every pixel of
 * the hit zone stays visible (SC-002: no invisible hit margin).
 */
export const FLARE_INNER_INTENSITY = 1.0;
export const FLARE_OUTER_INTENSITY = 0.4;
export const FLARE_OPACITY = 0.85;

/**
 * Orb form (spec 005 US4): picture-less characters render as a glowing orb
 * instead of a portrait card. The interior pick disc plus the link ring
 * roughly match the card's footprint at the same star size (clarified rule):
 * disc radius 0.9 ≈ card half-extents 0.8×1.0, and the ring reuses the card's
 * border-zone extents so US1's size floors apply to orbs unchanged. The
 * visible sphere is drawn smaller inside the disc (clarified: hit area may
 * exceed the visible sphere), leaving room for the name label.
 */
export const ORB_DISC_RADIUS = 0.9;
export const ORB_RING_OUT = BORDER_ZONE_OUT;
export const ORB_RING_IN = BORDER_ZONE_IN;
/** Orb texture resolution (px, square; the pick disc is inscribed in it). */
export const ORB_TEX_SIZE = 256;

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

/**
 * Glow halo sprite: square side in world units at glowSize = 1 (multiplied by
 * the character's glowSize, and by starSize via the group scale).
 */
export const GLOW_BASE_SIZE = 3.6;
export const GLOW_OPACITY = 0.85;

/**
 * Camera focus flight (spec 003, search & focus): eased flight duration and
 * the clamp applied to the current camera-to-target distance so the focused
 * star lands at a comfortable reading distance.
 */
export const FOCUS_FLIGHT_MS = 500;
export const FOCUS_DISTANCE_MIN = 5;
export const FOCUS_DISTANCE_MAX = 16;

/** Background starfield: point count and shell radii (far outside the working volume). */
export const STARFIELD_COUNT = 2400;
export const STARFIELD_RADIUS_MIN = 350;
export const STARFIELD_RADIUS_MAX = 950;

/** Palette. */
export const COLOR_BACKGROUND = 0x05060a; // near-black deep space (spec 002)
export const COLOR_RUBBER_BAND = 0x8ab4ff;
export const CARD_BORDER_DEFAULT = '#3a4150';
export const CARD_BORDER_SELECTED = '#ffc857';
export const CARD_BORDER_DROP_TARGET = '#66bb6a';
