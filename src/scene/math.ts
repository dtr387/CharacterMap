/**
 * Pure geometry helpers for the scene layer. No renderer state — unit-tested.
 */

import * as THREE from 'three';
import type { Vec3 } from '../model';

export function toVector3(v: Vec3): THREE.Vector3 {
  return new THREE.Vector3(v.x, v.y, v.z);
}

export function toVec3(v: THREE.Vector3): Vec3 {
  return { x: v.x, y: v.y, z: v.z };
}

/**
 * Symmetric cubic ease-in-out for camera flights (spec 003, search & focus).
 * Input is clamped to [0, 1]; returns 0 at 0, 1 at 1, gentle at both ends.
 */
export function easeInOutCubic(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

/** Canonical unordered-pair key for two character ids. */
export function pairKey(a: string, b: string): string {
  return a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
}

export function splitPairKey(key: string): [string, string] {
  const i = key.indexOf('\u0000');
  return [key.slice(0, i), key.slice(i + 1)];
}

/**
 * Deterministic symmetric lateral offsets for `count` parallel links:
 * centered on 0, spaced by `spacing`. E.g. count=3 → [-s, 0, +s].
 */
export function arcOffsets(count: number, spacing: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push((i - (count - 1) / 2) * spacing);
  return out;
}

/**
 * Stable perpendicular to a (normalized) segment direction. Camera-independent
 * so arc shapes never change while orbiting. Blends the segment's horizontal
 * and vertical perpendiculars diagonally so parallel links stay visually
 * separated from both top-down and side-on viewpoints (a single-axis offset
 * disappears when viewed edge-on). Falls back to world X for near-vertical
 * segments.
 */
export function segmentPerpendicular(dir: THREE.Vector3): THREE.Vector3 {
  const p1 = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
  if (p1.lengthSq() < 1e-6) {
    p1.crossVectors(dir, new THREE.Vector3(1, 0, 0));
  }
  p1.normalize();
  const p2 = new THREE.Vector3().crossVectors(dir, p1).normalize();
  return p1.add(p2).normalize();
}

/**
 * Quadratic bezier from start to end whose midpoint is displaced laterally by
 * `offset` along the pair's stable perpendicular. `perp` must correspond to
 * the pair's canonical direction so all links of the pair offset consistently.
 * offset = 0 yields a straight segment.
 */
export function linkCurve(
  start: THREE.Vector3,
  end: THREE.Vector3,
  perp: THREE.Vector3,
  offset: number,
): THREE.QuadraticBezierCurve3 {
  const mid = start.clone().add(end).multiplyScalar(0.5);
  // A quadratic bezier passes through (P0 + 2*P1 + P2)/4 at t=0.5, so the
  // control point must be displaced by 2*offset for the curve to sit at offset.
  const control = mid.add(perp.clone().multiplyScalar(offset * 2));
  return new THREE.QuadraticBezierCurve3(start.clone(), control, end.clone());
}
