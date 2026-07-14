/**
 * NodeManager — one camera-facing billboard group per character:
 *   group (billboarded)
 *   ├─ card mesh (plane, canvas texture: picture/avatar + name + state border)
 *   ├─ handle ring (visible while the node is hovered)
 *   └─ handle hit disc (never rendered; generous raycast target for the ring)
 */

import * as THREE from 'three';
import type { Character, CharacterId } from '../model';
import { drawCard, type CardState } from './cardTexture';
import {
  CARD_HEIGHT,
  CARD_TEX_H,
  CARD_TEX_W,
  CARD_WIDTH,
  COLOR_HANDLE,
  HANDLE_HIT_RADIUS,
  HANDLE_OFFSET_X,
  HANDLE_RING_INNER,
  HANDLE_RING_OUTER,
} from './constants';
import { toVector3 } from './math';

export type NodePickKind = 'card' | 'handle';

interface NodeView {
  group: THREE.Group;
  card: THREE.Mesh;
  handleRing: THREE.Mesh;
  handleHit: THREE.Mesh;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  name: string;
  image: HTMLImageElement | null;
  /** Picture data URI currently loading/loaded; guards stale async loads. */
  pictureKey: string | undefined;
  state: CardState;
  disposed: boolean;
}

export class NodeManager {
  private readonly views = new Map<CharacterId, NodeView>();
  private hoveredId: CharacterId | null = null;
  private selectedId: CharacterId | null = null;
  private dropTargetId: CharacterId | null = null;

  constructor(private readonly parent: THREE.Object3D) {}

  add(character: Character): void {
    if (this.views.has(character.id)) {
      this.update(character);
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = CARD_TEX_W;
    canvas.height = CARD_TEX_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas context unavailable');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(CARD_WIDTH, CARD_HEIGHT),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.05 }),
    );
    card.userData = { kind: 'card' satisfies NodePickKind, characterId: character.id };

    const handleRing = new THREE.Mesh(
      new THREE.RingGeometry(HANDLE_RING_INNER, HANDLE_RING_OUTER, 32),
      new THREE.MeshBasicMaterial({
        color: COLOR_HANDLE,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.95,
        depthTest: false,
      }),
    );
    handleRing.position.set(HANDLE_OFFSET_X, 0, 0.03);
    handleRing.renderOrder = 10;
    handleRing.visible = false;

    const handleHit = new THREE.Mesh(
      new THREE.CircleGeometry(HANDLE_HIT_RADIUS, 16),
      new THREE.MeshBasicMaterial(),
    );
    handleHit.position.copy(handleRing.position);
    handleHit.visible = false; // never rendered; raycast via explicit list only
    handleHit.userData = { kind: 'handle' satisfies NodePickKind, characterId: character.id };

    const group = new THREE.Group();
    group.position.copy(toVector3(character.position));
    group.add(card, handleRing, handleHit);
    this.parent.add(group);

    const view: NodeView = {
      group,
      card,
      handleRing,
      handleHit,
      canvas,
      ctx,
      texture,
      name: character.name,
      image: null,
      pictureKey: undefined,
      state: { hovered: false, selected: false, dropTarget: false },
      disposed: false,
    };
    this.views.set(character.id, view);
    this.applyPicture(character.id, view, character.picture);
    this.redraw(character.id, view);
  }

  update(character: Character): void {
    const view = this.views.get(character.id);
    if (!view) {
      this.add(character);
      return;
    }
    view.group.position.copy(toVector3(character.position));
    view.name = character.name;
    if (view.pictureKey !== character.picture) {
      this.applyPicture(character.id, view, character.picture);
    }
    this.redraw(character.id, view);
  }

  remove(id: CharacterId): void {
    const view = this.views.get(id);
    if (!view) return;
    view.disposed = true;
    this.parent.remove(view.group);
    view.card.geometry.dispose();
    (view.card.material as THREE.Material).dispose();
    view.handleRing.geometry.dispose();
    (view.handleRing.material as THREE.Material).dispose();
    view.handleHit.geometry.dispose();
    (view.handleHit.material as THREE.Material).dispose();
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

  cardMeshes(): THREE.Mesh[] {
    return [...this.views.values()].map((v) => v.card);
  }

  /** Raycast target for the hovered node's link handle (null when none). */
  handleHitMesh(id: CharacterId): THREE.Mesh | null {
    return this.views.get(id)?.handleHit ?? null;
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
    view.handleRing.visible = next.hovered;
    this.redraw(id, view);
  }

  private redraw(id: CharacterId, view: NodeView): void {
    drawCard(view.ctx, id, view.name, view.image, view.state);
    view.texture.needsUpdate = true;
  }

  private applyPicture(id: CharacterId, view: NodeView, picture: string | undefined): void {
    view.pictureKey = picture;
    view.image = null;
    if (!picture) return;
    const img = new Image();
    img.onload = () => {
      if (view.disposed || view.pictureKey !== picture) return;
      view.image = img;
      this.redraw(id, view);
    };
    img.src = picture; // self-contained data URI per the model contract
  }
}
