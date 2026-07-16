/**
 * MoveGizmo — Unity-style 3-axis translation gizmo on the selected star
 * (spec 003, Movement gizmo). Wraps Three.js TransformControls in translate
 * mode only:
 *
 *   - attaches to the selected character's billboard group; because the
 *     control works in world space, the per-frame billboard rotation and the
 *     starSize group scale never affect the arrows.
 *   - during a drag the group's position is mutated live by TransformControls;
 *     we re-route the character's links each change. The model is written once
 *     on release (mirrors card-drag semantics).
 *   - `active` is true while the pointer hovers or drags the gizmo — the
 *     InteractionController consults it so gizmo parts are never selection,
 *     hover, or link targets.
 *   - the helper is added to the scene directly and never appears in any
 *     explicit raycast list; sizing follows TransformControls' default
 *     camera-distance scaling.
 */

import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import type { CharacterId, CharacterMapModel } from '../model';
import { toVec3 } from './math';
import type { LinkManager } from './links';
import type { NodeManager } from './nodes';

export interface MoveGizmoDeps {
  camera: THREE.Camera;
  dom: HTMLElement;
  scene: THREE.Scene;
  nodes: NodeManager;
  links: LinkManager;
  model: CharacterMapModel;
  /** Gizmo drag started (true) / ended (false): coordinate OrbitControls. */
  onDraggingChanged: (dragging: boolean) => void;
}

export class MoveGizmo {
  private readonly transform: TransformControls;
  private readonly helper: THREE.Object3D;
  private attachedId: CharacterId | null = null;

  constructor(private readonly deps: MoveGizmoDeps) {
    this.transform = new TransformControls(deps.camera, deps.dom);
    this.transform.setMode('translate'); // translate only — never rotate/scale
    this.helper = this.transform.getHelper();
    this.helper.visible = false;
    deps.scene.add(this.helper);

    this.transform.addEventListener('objectChange', () => {
      // Live visual re-route while dragging; the model is written on release.
      if (this.attachedId) this.deps.links.onCharacterMoved(this.attachedId);
    });
    this.transform.addEventListener('dragging-changed', (event) => {
      const dragging = (event as { value?: unknown }).value === true;
      if (!dragging) this.commit();
      this.deps.onDraggingChanged(dragging);
    });
  }

  /** True while the pointer is over a gizmo part or a gizmo drag is running. */
  get active(): boolean {
    return this.transform.dragging || this.transform.axis !== null;
  }

  /**
   * Attach to a character's star, or detach for null. Ids without a live node
   * (deleted character, stale selection) also detach.
   */
  setTarget(id: CharacterId | null): void {
    const group = id ? this.deps.nodes.groupOf(id) : null;
    if (!id || !group) {
      this.detach();
      return;
    }
    this.attachedId = id;
    this.transform.attach(group);
    this.helper.visible = true;
  }

  /**
   * Re-resolve the current target's node (after character-removed or
   * document-replaced the attached group may be stale or gone).
   */
  refresh(): void {
    this.setTarget(this.attachedId);
  }

  dispose(): void {
    this.detach();
    this.deps.scene.remove(this.helper);
    this.transform.dispose();
  }

  private detach(): void {
    this.attachedId = null;
    this.transform.detach();
    this.helper.visible = false;
  }

  /** Drag released: write the final position to the model, once. */
  private commit(): void {
    const id = this.attachedId;
    if (!id) return;
    const pos = this.deps.nodes.positionOf(id);
    if (pos && this.deps.model.getCharacter(id)) {
      this.deps.model.updateCharacter(id, { position: toVec3(pos) });
    }
  }
}
