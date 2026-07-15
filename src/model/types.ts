/**
 * Domain types for CharacterMap. See specs/001-core-node-graph.md.
 *
 * This module (and everything under src/model/) must stay free of Three.js,
 * React, and DOM dependencies.
 */

export type CharacterId = string;
export type RelationTypeId = string;
export type LinkId = string;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Character {
  id: CharacterId;
  /** Required, non-empty after trimming. */
  name: string;
  /**
   * Self-contained image data URI. Callers must downscale to fit within
   * 512×512 before storing (see spec, Persistence). Undefined = default avatar.
   */
  picture?: string;
  description: string;
  position: Vec3;
  /**
   * Star-glow tint as a CSS hex color (e.g. "#66ccff"). Undefined = automatic
   * hue derived deterministically from the id (see effectiveGlowColor).
   */
  glowColor?: string;
  /** Glow-halo scale multiplier, range 0.25–3. Undefined = 1. */
  glowSize?: number;
  /**
   * Whole-star scale multiplier (card, glow, link handle, and their hit
   * targets scale together), range 0.5–2.5. Undefined = 1.
   */
  starSize?: number;
}

export type LineStyle = 'solid' | 'dashed' | 'dotted';

export interface RelationType {
  id: RelationTypeId;
  /** Required, non-empty after trimming. */
  name: string;
  /** CSS hex color, e.g. "#e91e63". */
  color: string;
  lineStyle: LineStyle;
}

export interface Link {
  id: LinkId;
  sourceId: CharacterId;
  targetId: CharacterId;
  typeId: RelationTypeId;
  /** true = one-way source→target; false = two-way. */
  directed: boolean;
  /** How source relates to target. */
  summaryForward: string;
  /**
   * How target relates to source. Preserved (but hidden by UIs) while the
   * link is directed, so toggling one-way → two-way restores it.
   */
  summaryReverse: string;
}

export interface CameraState {
  position: Vec3;
  /** Orbit target the camera looks at. Both are needed to restore a view. */
  target: Vec3;
}

/**
 * Legacy version-1 save-file schema (spec 001, before the glow fields
 * existed). Still accepted by loadMap, which migrates it to version 2.
 */
export interface MapFileV1 {
  version: 1;
  characters: Character[];
  relationTypes: RelationType[];
  links: Link[];
  camera: CameraState;
}

/**
 * Version-2 save-file schema (spec 002): characters may carry glowColor /
 * glowSize / starSize. Saves always write this version.
 */
export interface MapFileV2 {
  version: 2;
  characters: Character[];
  relationTypes: RelationType[];
  links: Link[];
  camera: CameraState;
}

/** The current save-file format: what toFile() writes. Bump on breaking changes and migrate on load. */
export type MapFile = MapFileV2;
