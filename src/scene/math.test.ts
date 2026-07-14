import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { arcOffsets, linkCurve, pairKey, segmentPerpendicular, splitPairKey } from './math';

describe('pairKey', () => {
  it('is order-independent', () => {
    expect(pairKey('a', 'b')).toBe(pairKey('b', 'a'));
  });

  it('distinguishes different pairs and round-trips through splitPairKey', () => {
    expect(pairKey('a', 'b')).not.toBe(pairKey('a', 'c'));
    expect(splitPairKey(pairKey('c2', 'c1'))).toEqual(['c1', 'c2']);
  });
});

describe('arcOffsets', () => {
  it('gives a single straight line for one link', () => {
    expect(arcOffsets(1, 0.5)).toEqual([0]);
  });

  it('is symmetric around zero and deterministic', () => {
    expect(arcOffsets(3, 0.5)).toEqual([-0.5, 0, 0.5]);
    expect(arcOffsets(2, 0.4)).toEqual([-0.2, 0.2]);
    expect(arcOffsets(4, 1)).toEqual([-1.5, -0.5, 0.5, 1.5]);
  });
});

describe('segmentPerpendicular', () => {
  it('returns a unit vector orthogonal to the direction', () => {
    const dir = new THREE.Vector3(1, 2, 3).normalize();
    const perp = segmentPerpendicular(dir);
    expect(perp.length()).toBeCloseTo(1);
    expect(perp.dot(dir)).toBeCloseTo(0);
  });

  it('handles near-vertical segments without degenerating', () => {
    const dir = new THREE.Vector3(0, 1, 0);
    const perp = segmentPerpendicular(dir);
    expect(perp.length()).toBeCloseTo(1);
    expect(perp.dot(dir)).toBeCloseTo(0);
  });
});

describe('linkCurve', () => {
  const start = new THREE.Vector3(-2, 0, 0);
  const end = new THREE.Vector3(2, 0, 0);
  const perp = segmentPerpendicular(new THREE.Vector3(1, 0, 0));

  it('hits both endpoints exactly', () => {
    const curve = linkCurve(start, end, perp, 0.7);
    expect(curve.getPoint(0).distanceTo(start)).toBeCloseTo(0);
    expect(curve.getPoint(1).distanceTo(end)).toBeCloseTo(0);
  });

  it('passes through the midpoint displaced by exactly the offset', () => {
    const offset = 0.6;
    const curve = linkCurve(start, end, perp, offset);
    const expectedMid = start.clone().add(end).multiplyScalar(0.5).add(perp.clone().multiplyScalar(offset));
    expect(curve.getPoint(0.5).distanceTo(expectedMid)).toBeCloseTo(0);
  });

  it('is a straight segment when offset is zero', () => {
    const curve = linkCurve(start, end, perp, 0);
    const mid = start.clone().add(end).multiplyScalar(0.5);
    expect(curve.getPoint(0.5).distanceTo(mid)).toBeCloseTo(0);
  });
});
