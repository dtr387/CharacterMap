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

/** Serialized save-file schema. Bump the version on breaking changes and migrate on load. */
export interface MapFileV1 {
  version: 1;
  characters: Character[];
  relationTypes: RelationType[];
  links: Link[];
  camera: CameraState;
}
