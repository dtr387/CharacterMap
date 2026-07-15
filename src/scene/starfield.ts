/**
 * Background starfield (spec 002): a static shell of faint star points far
 * outside the working volume. Pure scenery — it is never added to any raycast
 * target list (picking uses explicit mesh lists, see InteractionController),
 * so clicking a background star behaves exactly like clicking empty space.
 */

import * as THREE from 'three';
import {
  STARFIELD_COUNT,
  STARFIELD_RADIUS_MAX,
  STARFIELD_RADIUS_MIN,
} from './constants';

/** Soft round dot so points read as stars instead of hard squares. */
function makeStarTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.35, 'rgba(255, 255, 255, 0.6)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Uniform random point on a shell between the two radii. */
function randomShellPosition(out: THREE.Vector3): THREE.Vector3 {
  // Random direction (normalized gaussian-ish via random point in cube, retry center).
  do {
    out.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1);
  } while (out.lengthSq() < 1e-4);
  out.normalize();
  const radius =
    STARFIELD_RADIUS_MIN + Math.random() * (STARFIELD_RADIUS_MAX - STARFIELD_RADIUS_MIN);
  return out.multiplyScalar(radius);
}

function buildPoints(
  count: number,
  pixelSize: number,
  texture: THREE.Texture,
): THREE.Points {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const v = new THREE.Vector3();
  const color = new THREE.Color();
  for (let i = 0; i < count; i++) {
    randomShellPosition(v).toArray(positions, i * 3);
    // Subtle brightness + temperature variation: faint blue-white to warm white.
    const brightness = 0.25 + Math.random() * 0.75;
    const warmth = Math.random();
    color.setRGB(
      brightness * (0.75 + 0.25 * warmth),
      brightness * (0.8 + 0.15 * warmth),
      brightness,
    );
    color.toArray(colors, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: pixelSize,
    sizeAttenuation: false, // constant pixel size — reads as a distant backdrop
    map: texture,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false; // the shell surrounds the camera; never cull
  points.renderOrder = -100; // behind everything
  return points;
}

export interface Starfield {
  object: THREE.Object3D;
  dispose(): void;
}

export function createStarfield(): Starfield {
  const texture = makeStarTexture();
  const group = new THREE.Group();
  // Two layers with different point sizes for size variation.
  const layers = [
    buildPoints(Math.round(STARFIELD_COUNT * 0.7), 2, texture),
    buildPoints(Math.round(STARFIELD_COUNT * 0.3), 3.5, texture),
  ];
  for (const layer of layers) group.add(layer);
  return {
    object: group,
    dispose() {
      for (const layer of layers) {
        layer.geometry.dispose();
        (layer.material as THREE.Material).dispose();
      }
      texture.dispose();
    },
  };
}
