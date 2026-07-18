/**
 * NodeManager — one camera-facing billboard group per character (a "star"):
 *   group (billboarded; scaled by starSize so interior, glow, and hit targets
 *   all scale together — spec 002)
 *   ├─ glow halo sprite (additive radial gradient, tinted by the effective
 *   │  glow color; never a raycast target)
 *   ├─ interior mesh ('card' pick kind) — form is derived state (spec 005
 *   │  US4): with a picture it is the portrait-card plane (canvas texture:
 *   │  picture + name + state border); without one it is a pick disc drawn as
 *   │  a glowing orb with the name beneath (orbTexture.ts)
 *   └─ border/ring mesh ('border' pick kind) straddling the interior's edge —
 *      drags starting there draw links (spec 003): a rectangular frame for
 *      cards, a circular annulus for orbs. Rendered as the visible hover
 *      flare since spec 005 US1, so the flare IS the pointer target.
 *
 * Adding/removing a picture flips the form in place (same meshes, same group,
 * new geometry + texture), so links, selection, and the gizmo — all attached
 * to the group — survive untouched (contracts invariant 5).
 */

import * as THREE from 'three';
import { effectiveGlowColor, type Character, type CharacterId } from '../model';
import { drawCard, type CardState } from './cardTexture';
import { drawOrb } from './orbTexture';
import {
  BORDER_MIN_WORLD_THICKNESS,
  BORDER_ZONE_IN,
  BORDER_ZONE_OUT,
  CARD_HEIGHT,
  CARD_TEX_H,
  CARD_TEX_W,
  CARD_WIDTH,
  FLARE_INNER_INTENSITY,
  FLARE_OPACITY,
  FLARE_OUTER_INTENSITY,
  GLOW_BASE_SIZE,
  GLOW_OPACITY,
  ORB_DISC_RADIUS,
  ORB_RING_IN,
  ORB_RING_OUT,
  ORB_TEX_SIZE,
} from './constants';
import { toVector3 } from './math';

export type NodePickKind = 'card' | 'border';

/** Presentation form, derived from picture presence (spec 005 US4, FR-007). */
type NodeForm = 'card' | 'orb';

function formFor(character: Character): NodeForm {
  return character.picture === undefined ? 'orb' : 'card';
}

/** Circle segment count for orb pick/ring geometry (smooth at scene scale). */
const ORB_SEGMENTS = 48;

interface NodeView {
  group: THREE.Group;
  /** Interior pick mesh ('card' kind): portrait-card plane or orb pick disc. */
  card: THREE.Mesh;
  glow: THREE.Sprite;
  borderHit: THREE.Mesh;
  form: NodeForm;
  /** Local thickness multiplier the current borderHit geometry was built with. */
  borderScale: number;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  name: string;
  /** Effective glow color (#rrggbb); tints the halo and the default avatar. */
  glowColor: string;
  image: HTMLImageElement | null;
  /** Picture data URI currently loading/loaded; guards stale async loads. */
  pictureKey: string | undefined;
  state: CardState;
  disposed: boolean;
}

/**
 * Frame-shaped geometry straddling the card edge: outer rect extends
 * `BORDER_ZONE_OUT * k` beyond the card, the hole is inset `BORDER_ZONE_IN * k`
 * inside it. `k` (≥ 1) thickens the frame for small stars so the world-space
 * zone never drops below BORDER_MIN_WORLD_THICKNESS (spec 003 AC1).
 */
function makeBorderGeometry(k: number): THREE.ShapeGeometry {
  const ow = CARD_WIDTH / 2 + BORDER_ZONE_OUT * k;
  const oh = CARD_HEIGHT / 2 + BORDER_ZONE_OUT * k;
  const iw = Math.max(0.05, CARD_WIDTH / 2 - BORDER_ZONE_IN * k);
  const ih = Math.max(0.05, CARD_HEIGHT / 2 - BORDER_ZONE_IN * k);
  const outer = new THREE.Shape();
  outer.moveTo(-ow, -oh);
  outer.lineTo(ow, -oh);
  outer.lineTo(ow, oh);
  outer.lineTo(-ow, oh);
  outer.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-iw, -ih);
  hole.lineTo(iw, -ih);
  hole.lineTo(iw, ih);
  hole.lineTo(-iw, ih);
  hole.closePath();
  outer.holes.push(hole);
  const geometry = new THREE.ShapeGeometry(outer);
  applyFlareGradient(geometry, (x, y) => Math.abs(x) > iw + 1e-4 || Math.abs(y) > ih + 1e-4);
  return geometry;
}

/**
 * Per-vertex grayscale gradient for a flare mesh (spec 005 US1): vertices on
 * the band's inner boundary get FLARE_INNER_INTENSITY, outer-boundary ones
 * FLARE_OUTER_INTENSITY. The material's color (the star's effective glow
 * color) multiplies through, and additive blending renders lower intensities
 * dimmer — so the flare is brightest where it meets the card's canvas border
 * pass and fades outward, without ever reaching zero (SC-002: no invisible
 * hit margin beyond the visible flare).
 */
function applyFlareGradient(
  geometry: THREE.BufferGeometry,
  isOuter: (x: number, y: number) => boolean,
): void {
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const intensity = isOuter(position.getX(i), position.getY(i))
      ? FLARE_OUTER_INTENSITY
      : FLARE_INNER_INTENSITY;
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = intensity;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/**
 * Annulus geometry straddling the orb's silhouette (spec 005 US4): the link
 * ring runs from `ORB_RING_IN * k` inside the pick-disc edge to
 * `ORB_RING_OUT * k` beyond it — the circular counterpart of the card's
 * border frame, sharing the card's zone extents and `k` floor so US1's
 * sizing rules apply to orbs unchanged (clarified rule).
 */
function makeOrbRingGeometry(k: number): THREE.ShapeGeometry {
  const outerR = ORB_DISC_RADIUS + ORB_RING_OUT * k;
  const innerR = Math.max(0.05, ORB_DISC_RADIUS - ORB_RING_IN * k);
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geometry = new THREE.ShapeGeometry(shape, ORB_SEGMENTS);
  const mid = (innerR + outerR) / 2;
  applyFlareGradient(geometry, (x, y) => Math.hypot(x, y) > mid);
  return geometry;
}

/** Border/ring hit geometry for a form at thickness multiplier `k`. */
function makeBorderGeometryFor(form: NodeForm, k: number): THREE.ShapeGeometry {
  return form === 'orb' ? makeOrbRingGeometry(k) : makeBorderGeometry(k);
}

/** Interior pick geometry for a form: card plane or orb disc. */
function makeInteriorGeometry(form: NodeForm): THREE.BufferGeometry {
  return form === 'orb'
    ? new THREE.CircleGeometry(ORB_DISC_RADIUS, ORB_SEGMENTS)
    : new THREE.PlaneGeometry(CARD_WIDTH, CARD_HEIGHT);
}

/** Canvas texture dimensions for a form (card portrait vs square orb). */
function canvasSizeFor(form: NodeForm): { width: number; height: number } {
  return form === 'orb'
    ? { width: ORB_TEX_SIZE, height: ORB_TEX_SIZE }
    : { width: CARD_TEX_W, height: CARD_TEX_H };
}

/** Additive glow-colored flare material for a border/ring hit mesh (spec 005). */
function makeFlareMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: FLARE_OPACITY,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

/** Radial white gradient shared by every glow sprite; tinted via material color. */
function makeGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
  gradient.addColorStop(0.25, 'rgba(255, 255, 255, 0.45)');
  gradient.addColorStop(0.55, 'rgba(255, 255, 255, 0.14)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export class NodeManager {
  private readonly views = new Map<CharacterId, NodeView>();
  /** Shared by all glow sprites; survives clear(), disposed with the manager. */
  private readonly glowTexture = makeGlowTexture();
  private hoveredId: CharacterId | null = null;
  private selectedId: CharacterId | null = null;
  private dropTargetId: CharacterId | null = null;

  constructor(private readonly parent: THREE.Object3D) {}

  add(character: Character): void {
    if (this.views.has(character.id)) {
      this.update(character);
      return;
    }
    const form = formFor(character);
    const canvas = document.createElement('canvas');
    const size = canvasSizeFor(form);
    canvas.width = size.width;
    canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    const card = new THREE.Mesh(
      makeInteriorGeometry(form),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.05 }),
    );
    card.userData = { kind: 'card' satisfies NodePickKind, characterId: character.id };

    // Border link zone (spec 003): frame/ring around the interior's edge,
    // raycast via explicit list only. Slightly in front of the interior mesh
    // so it wins the pick where the two overlap. Rendered as the visible
    // hover flare (spec 005 US1) — raycast hits it whether visible or not, so
    // the visible flare and the pointer target are the same surface.
    const borderHit = new THREE.Mesh(makeBorderGeometryFor(form, 1), makeFlareMaterial());
    borderHit.position.set(0, 0, 0.02);
    borderHit.visible = false; // shown only while hovered (refreshState)
    borderHit.userData = { kind: 'border' satisfies NodePickKind, characterId: character.id };

    // Glow halo: additive sprite behind the card. Not in any raycast target
    // list (picking uses explicit lists), so it never intercepts clicks.
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTexture,
        color: 0xffffff,
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: GLOW_OPACITY,
        depthWrite: false,
      }),
    );
    glow.position.set(0, 0, -0.08);
    glow.renderOrder = -1;

    const group = new THREE.Group();
    group.position.copy(toVector3(character.position));
    group.add(glow, card, borderHit);
    this.parent.add(group);

    const view: NodeView = {
      group,
      card,
      glow,
      borderHit,
      form,
      borderScale: 1,
      canvas,
      ctx,
      texture,
      name: character.name,
      glowColor: effectiveGlowColor(character),
      image: null,
      pictureKey: undefined,
      state: { hovered: false, selected: false, dropTarget: false },
      disposed: false,
    };
    this.views.set(character.id, view);
    this.applyStar(view, character);
    this.applyPicture(view, character.picture);
    this.redraw(view);
  }

  update(character: Character): void {
    const view = this.views.get(character.id);
    if (!view) {
      this.add(character);
      return;
    }
    const form = formFor(character);
    if (form !== view.form) this.switchForm(view, form);
    view.group.position.copy(toVector3(character.position));
    view.name = character.name;
    this.applyStar(view, character);
    if (view.pictureKey !== character.picture) {
      this.applyPicture(view, character.picture);
    }
    this.redraw(view);
  }

  /**
   * Picture presence flipped (spec 005 US4): swap the interior and border
   * geometries in place. The meshes, their userData, and the group survive,
   * so selection, links, gizmo attachment, and raycast lists stay valid
   * (contracts invariant 5); position/scale live on the untouched group.
   */
  private switchForm(view: NodeView, form: NodeForm): void {
    view.form = form;
    view.card.geometry.dispose();
    view.card.geometry = makeInteriorGeometry(form);
    // Resizing the canvas clears it; redraw() repaints it below.
    const size = canvasSizeFor(form);
    view.canvas.width = size.width;
    view.canvas.height = size.height;
    // The GPU texture's storage was allocated at the old canvas dimensions
    // (immutable once uploaded), so needsUpdate alone cannot re-upload at the
    // new size — replace the CanvasTexture outright and rebind the material.
    view.texture.dispose();
    view.texture = new THREE.CanvasTexture(view.canvas);
    view.texture.colorSpace = THREE.SRGBColorSpace;
    view.texture.anisotropy = 4;
    const material = view.card.material as THREE.MeshBasicMaterial;
    material.map = view.texture;
    material.needsUpdate = true;
    // Force applyStar's border rebuild so the frame/ring matches the new form
    // even when the thickness multiplier k is unchanged.
    view.borderScale = -1;
  }

  /** Apply glow color, glow scale, and whole-star scale (spec 002), live. */
  private applyStar(view: NodeView, character: Character): void {
    view.glowColor = effectiveGlowColor(character);
    (view.glow.material as THREE.SpriteMaterial).color.set(view.glowColor);
    // Flare band tint follows the effective glow color live (spec 005 FR-002).
    (view.borderHit.material as THREE.MeshBasicMaterial).color.set(view.glowColor);
    // Local sprite scale carries glowSize; the group scale carries starSize,
    // so card, glow, and the border hit frame all scale together.
    view.glow.scale.setScalar(GLOW_BASE_SIZE * (character.glowSize ?? 1));
    const starSize = character.starSize ?? 1;
    view.group.scale.setScalar(starSize);
    // Keep the border zone's world thickness above the floor: at small
    // starSize the local frame/ring is rebuilt proportionally thicker
    // (spec 003; both forms share the extents and floor — spec 005).
    const baseTotal = BORDER_ZONE_OUT + BORDER_ZONE_IN;
    const k = Math.max(1, BORDER_MIN_WORLD_THICKNESS / (baseTotal * starSize));
    if (Math.abs(k - view.borderScale) > 1e-3) {
      view.borderScale = k;
      view.borderHit.geometry.dispose();
      view.borderHit.geometry = makeBorderGeometryFor(view.form, k);
    }
  }

  remove(id: CharacterId): void {
    const view = this.views.get(id);
    if (!view) return;
    view.disposed = true;
    this.parent.remove(view.group);
    (view.glow.material as THREE.Material).dispose(); // shared texture stays
    view.card.geometry.dispose();
    (view.card.material as THREE.Material).dispose();
    view.borderHit.geometry.dispose();
    (view.borderHit.material as THREE.Material).dispose();
    view.texture.dispose();
    this.views.delete(id);
    if (this.hoveredId === id) this.hoveredId = null;
    if (this.selectedId === id) this.selectedId = null;
    if (this.dropTargetId === id) this.dropTargetId = null;
  }

  clear(): void {
    for (const id of [...this.views.keys()]) this.remove(id);
  }

  has(id: CharacterId): boolean {
    return this.views.has(id);
  }

  ids(): CharacterId[] {
    return [...this.views.keys()];
  }

  /** Live world position (reflects an in-progress drag, unlike the model). */
  positionOf(id: CharacterId): THREE.Vector3 | null {
    const view = this.views.get(id);
    return view ? view.group.position.clone() : null;
  }

  /** Move the visual only (during drag); the model is written on release. */
  setLivePosition(id: CharacterId, position: THREE.Vector3): void {
    this.views.get(id)?.group.position.copy(position);
  }

  /** Interior pick meshes ('card' kind: card plane or orb disc), one per node. */
  cardMeshes(): THREE.Mesh[] {
    return [...this.views.values()].map((v) => v.card);
  }

  /** Border frame/ring raycast targets ('border' kind), one per node (spec 003). */
  borderMeshes(): THREE.Mesh[] {
    return [...this.views.values()].map((v) => v.borderHit);
  }

  /** The star's scene-graph root (for the movement gizmo to attach to). */
  groupOf(id: CharacterId): THREE.Group | null {
    return this.views.get(id)?.group ?? null;
  }

  setHovered(id: CharacterId | null): void {
    if (this.hoveredId === id) return;
    const prev = this.hoveredId;
    this.hoveredId = id;
    this.refreshState(prev);
    this.refreshState(id);
  }

  setSelected(id: CharacterId | null): void {
    if (this.selectedId === id) return;
    const prev = this.selectedId;
    this.selectedId = id;
    this.refreshState(prev);
    this.refreshState(id);
  }

  setDropTarget(id: CharacterId | null): void {
    if (this.dropTargetId === id) return;
    const prev = this.dropTargetId;
    this.dropTargetId = id;
    this.refreshState(prev);
    this.refreshState(id);
  }

  get hovered(): CharacterId | null {
    return this.hoveredId;
  }

  /** Face every card toward the camera; call once per frame. */
  billboardAll(camera: THREE.Camera): void {
    for (const view of this.views.values()) {
      view.group.quaternion.copy(camera.quaternion);
    }
  }

  dispose(): void {
    this.clear();
    this.glowTexture.dispose();
  }

  private refreshState(id: CharacterId | null): void {
    if (!id) return;
    const view = this.views.get(id);
    if (!view) return;
    const next: CardState = {
      hovered: this.hoveredId === id,
      selected: this.selectedId === id,
      dropTarget: this.dropTargetId === id,
    };
    const cur = view.state;
    if (cur.hovered === next.hovered && cur.selected === next.selected && cur.dropTarget === next.dropTarget) {
      return;
    }
    view.state = next;
    // Visible flare on the border hit mesh itself (spec 005 US1). Priority
    // matches the canvas border pass: drop-target outranks the flare, so
    // during a link drag the target card shows green, not a flare band.
    view.borderHit.visible = next.hovered && !next.dropTarget;
    this.redraw(view);
  }

  private redraw(view: NodeView): void {
    if (view.form === 'orb') {
      drawOrb(view.ctx, view.glowColor, view.name, view.state);
    } else {
      drawCard(view.ctx, view.glowColor, view.name, view.image, view.state);
    }
    view.texture.needsUpdate = true;
  }

  private applyPicture(view: NodeView, picture: string | undefined): void {
    view.pictureKey = picture;
    view.image = null;
    if (!picture) return;
    const img = new Image();
    img.onload = () => {
      if (view.disposed || view.pictureKey !== picture) return;
      view.image = img;
      this.redraw(view);
    };
    img.src = picture; // self-contained data URI per the model contract
  }
}
