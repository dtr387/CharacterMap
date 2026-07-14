/**
 * InteractionController — pointer state machine for the scene (spec, Interactions):
 *
 *   - <4px pointer travel = click: select node / link, or clear on empty space
 *     (clear is deferred briefly so a double-click can cancel it).
 *   - drag from a node's card body = move the node on its camera-facing plane
 *     (live visual update; model.updateCharacter written on release).
 *   - drag from the hover-revealed link handle = rubber-band link line; release
 *     over another node calls actions.requestCreateLink, anything else cancels.
 *   - double-click empty space = actions.requestCreateCharacter at the point on
 *     the camera-facing plane through the current orbit target.
 *   - left-drag from empty space / a link falls through to OrbitControls.
 *
 * The pointerdown listener is registered in the capture phase so that node
 * gestures can disable OrbitControls before it sees the event.
 *
 * Double-clicks are detected manually (two sub-threshold clicks within
 * DOUBLE_CLICK_MS / DOUBLE_CLICK_RADIUS_PX) instead of the native 'dblclick'
 * event: the native event also fires after clicks that dragged more than the
 * 4px threshold, which would contradict the spec's click definition.
 */

import * as THREE from 'three';
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { CharacterId, CharacterMapModel, LinkId } from '../model';
import type { SceneActions, SelectionStore } from '../app/types';
import {
  CLICK_DRAG_THRESHOLD_PX,
  COLOR_RUBBER_BAND,
  DOUBLE_CLICK_MS,
  DOUBLE_CLICK_RADIUS_PX,
} from './constants';
import { toVec3 } from './math';
import type { LinkManager } from './links';
import type { NodeManager } from './nodes';

type PendingSource =
  | { kind: 'card'; characterId: CharacterId }
  | { kind: 'handle'; characterId: CharacterId }
  | { kind: 'link'; linkId: LinkId }
  | { kind: 'empty' };

type DragState =
  | { mode: 'idle' }
  | { mode: 'pending'; startX: number; startY: number; source: PendingSource }
  | { mode: 'move-node'; characterId: CharacterId; plane: THREE.Plane; grabOffset: THREE.Vector3 }
  | { mode: 'link-drag'; sourceId: CharacterId; plane: THREE.Plane }
  | { mode: 'camera' };

export interface InteractionDeps {
  dom: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  scene: THREE.Scene;
  nodes: NodeManager;
  links: LinkManager;
  model: CharacterMapModel;
  selection: SelectionStore;
  actions: SceneActions;
}

export class InteractionController {
  private state: DragState = { mode: 'idle' };
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private pendingClearTimer: ReturnType<typeof setTimeout> | null = null;
  /** Last sub-threshold click on empty space, for manual double-click detection. */
  private lastEmptyClick: { time: number; x: number; y: number } | null = null;
  private hoveredLink: LinkId | null = null;
  private rubberBand: THREE.Line | null = null;
  private readonly disposers: Array<() => void> = [];

  constructor(private readonly deps: InteractionDeps) {
    const { dom } = deps;
    const on = <K extends keyof HTMLElementEventMap>(
      type: K,
      handler: (e: HTMLElementEventMap[K]) => void,
      options?: AddEventListenerOptions,
    ): void => {
      dom.addEventListener(type, handler, options);
      this.disposers.push(() => dom.removeEventListener(type, handler, options));
    };
    on('pointerdown', (e) => this.onPointerDown(e), { capture: true });
    on('pointermove', (e) => this.onPointerMove(e));
    on('pointerup', (e) => this.onPointerUp(e));
    on('pointercancel', () => this.abortGesture());
    on('pointerleave', () => {
      if (this.state.mode === 'idle') this.setHover(null, null);
    });
  }

  dispose(): void {
    this.cancelPendingClear();
    this.removeRubberBand();
    for (const off of this.disposers) off();
    this.disposers.length = 0;
  }

  // ---- picking --------------------------------------------------------------

  private updateRayFromEvent(e: MouseEvent): void {
    const rect = this.deps.dom.getBoundingClientRect();
    this.ndc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.ndc, this.deps.camera);
  }

  private pickHandle(): CharacterId | null {
    const hovered = this.deps.nodes.hovered;
    if (!hovered) return null;
    const hit = this.deps.nodes.handleHitMesh(hovered);
    if (!hit) return null;
    return this.raycaster.intersectObject(hit, false).length > 0 ? hovered : null;
  }

  private pickNode(): CharacterId | null {
    const hits = this.raycaster.intersectObjects(this.deps.nodes.cardMeshes(), false);
    const first = hits[0];
    return first ? ((first.object.userData['characterId'] as CharacterId) ?? null) : null;
  }

  private pickLink(): LinkId | null {
    const hits = this.raycaster.intersectObjects(this.deps.links.tubeMeshes(), false);
    const first = hits[0];
    return first ? ((first.object.userData['linkId'] as LinkId) ?? null) : null;
  }

  /** Camera-facing plane through `point`, intersected with the pointer ray. */
  private cameraPlaneThrough(point: THREE.Vector3): THREE.Plane {
    const normal = new THREE.Vector3();
    this.deps.camera.getWorldDirection(normal);
    return new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
  }

  private intersectPlane(plane: THREE.Plane): THREE.Vector3 | null {
    const out = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(plane, out);
  }

  // ---- pointer handlers -------------------------------------------------------

  private onPointerDown(e: PointerEvent): void {
    if (e.button !== 0) return; // middle/right stay with OrbitControls
    this.cancelPendingClear();
    if (this.state.mode !== 'idle') return;

    this.updateRayFromEvent(e);
    const handleId = this.pickHandle();
    const nodeId = handleId ? null : this.pickNode();

    let source: PendingSource;
    if (handleId) {
      source = { kind: 'handle', characterId: handleId };
    } else if (nodeId) {
      source = { kind: 'card', characterId: nodeId };
    } else {
      const linkId = this.pickLink();
      source = linkId ? { kind: 'link', linkId } : { kind: 'empty' };
    }

    if (source.kind === 'card' || source.kind === 'handle') {
      // Keep OrbitControls from seeing this gesture (we run in capture phase).
      this.deps.controls.enabled = false;
      this.deps.dom.setPointerCapture(e.pointerId);
    }
    this.state = { mode: 'pending', startX: e.clientX, startY: e.clientY, source };
  }

  private onPointerMove(e: PointerEvent): void {
    switch (this.state.mode) {
      case 'idle':
        this.updateHover(e);
        return;
      case 'pending': {
        const dx = e.clientX - this.state.startX;
        const dy = e.clientY - this.state.startY;
        if (Math.hypot(dx, dy) < CLICK_DRAG_THRESHOLD_PX) return;
        this.beginDrag(this.state.source, e);
        return;
      }
      case 'move-node': {
        this.updateRayFromEvent(e);
        const hit = this.intersectPlane(this.state.plane);
        if (!hit) return;
        const pos = hit.add(this.state.grabOffset);
        this.deps.nodes.setLivePosition(this.state.characterId, pos);
        this.deps.links.onCharacterMoved(this.state.characterId); // live re-route
        return;
      }
      case 'link-drag': {
        this.updateRayFromEvent(e);
        const nodeUnderCursor = this.pickNode();
        const target = nodeUnderCursor && nodeUnderCursor !== this.state.sourceId ? nodeUnderCursor : null;
        this.deps.nodes.setDropTarget(target);
        const end = target
          ? this.deps.nodes.positionOf(target)
          : this.intersectPlane(this.state.plane);
        if (end) this.updateRubberBand(this.state.sourceId, end);
        return;
      }
      case 'camera':
        return; // OrbitControls owns the gesture
    }
  }

  private beginDrag(source: PendingSource, e: PointerEvent): void {
    this.updateRayFromEvent(e);
    switch (source.kind) {
      case 'card': {
        const pos = this.deps.nodes.positionOf(source.characterId);
        if (!pos) {
          this.state = { mode: 'idle' };
          return;
        }
        const plane = this.cameraPlaneThrough(pos);
        const hit = this.intersectPlane(plane);
        const grabOffset = hit ? pos.clone().sub(hit) : new THREE.Vector3();
        this.deps.nodes.setHovered(null);
        this.setCursor('grabbing');
        this.state = { mode: 'move-node', characterId: source.characterId, plane, grabOffset };
        return;
      }
      case 'handle': {
        const pos = this.deps.nodes.positionOf(source.characterId);
        if (!pos) {
          this.state = { mode: 'idle' };
          return;
        }
        this.deps.nodes.setHovered(null);
        this.setCursor('crosshair');
        this.createRubberBand();
        this.state = { mode: 'link-drag', sourceId: source.characterId, plane: this.cameraPlaneThrough(pos) };
        return;
      }
      case 'link':
      case 'empty':
        // Threshold exceeded on empty space / a link: it is a camera drag.
        this.state = { mode: 'camera' };
        return;
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.button !== 0) return;
    const state = this.state;
    this.state = { mode: 'idle' };

    switch (state.mode) {
      case 'pending':
        this.deps.controls.enabled = true;
        this.handleClick(state.source, e);
        break;
      case 'move-node': {
        const pos = this.deps.nodes.positionOf(state.characterId);
        if (pos && this.deps.model.getCharacter(state.characterId)) {
          this.deps.model.updateCharacter(state.characterId, { position: toVec3(pos) });
        }
        this.deps.controls.enabled = true;
        break;
      }
      case 'link-drag': {
        this.updateRayFromEvent(e);
        const target = this.pickNode();
        this.removeRubberBand();
        this.deps.nodes.setDropTarget(null);
        this.deps.controls.enabled = true;
        if (target && target !== state.sourceId) {
          this.deps.actions.requestCreateLink(state.sourceId, target);
        }
        break;
      }
      case 'camera':
      case 'idle':
        break;
    }
    this.updateHover(e);
  }

  private handleClick(source: PendingSource, e: PointerEvent): void {
    switch (source.kind) {
      case 'card':
      case 'handle':
        this.lastEmptyClick = null;
        this.deps.selection.set({ kind: 'character', id: source.characterId });
        break;
      case 'link':
        this.lastEmptyClick = null;
        this.deps.selection.set({ kind: 'link', id: source.linkId });
        break;
      case 'empty': {
        const prev = this.lastEmptyClick;
        const now = performance.now();
        if (
          prev &&
          now - prev.time <= DOUBLE_CLICK_MS &&
          Math.hypot(e.clientX - prev.x, e.clientY - prev.y) <= DOUBLE_CLICK_RADIUS_PX
        ) {
          // Double-click on empty space: create a character instead of clearing
          // the selection (the first click's deferred clear was cancelled by
          // this click's pointerdown).
          this.lastEmptyClick = null;
          this.updateRayFromEvent(e);
          const point = this.intersectPlane(this.cameraPlaneThrough(this.deps.controls.target));
          if (point) this.deps.actions.requestCreateCharacter(toVec3(point));
          break;
        }
        this.lastEmptyClick = { time: now, x: e.clientX, y: e.clientY };
        // Defer the clear so a second click can turn this into a double-click.
        this.pendingClearTimer = setTimeout(() => {
          this.pendingClearTimer = null;
          this.deps.selection.set({ kind: 'none' });
        }, DOUBLE_CLICK_MS);
        break;
      }
    }
  }

  private abortGesture(): void {
    const state = this.state;
    this.state = { mode: 'idle' };
    if (state.mode === 'move-node') {
      // Snap the visual back to the model's authoritative position.
      const character = this.deps.model.getCharacter(state.characterId);
      if (character) {
        this.deps.nodes.update(character);
        this.deps.links.onCharacterMoved(state.characterId);
      }
    }
    this.removeRubberBand();
    this.deps.nodes.setDropTarget(null);
    this.deps.controls.enabled = true;
    this.setCursor('');
  }

  // ---- hover ----------------------------------------------------------------

  private updateHover(e: MouseEvent): void {
    this.updateRayFromEvent(e);
    const handleId = this.pickHandle();
    if (handleId) {
      this.setHover(handleId, null);
      this.setCursor('crosshair');
      return;
    }
    const nodeId = this.pickNode();
    if (nodeId) {
      this.setHover(nodeId, null);
      this.setCursor('grab');
      return;
    }
    const linkId = this.pickLink();
    if (linkId) {
      this.setHover(null, linkId);
      this.setCursor('pointer');
      return;
    }
    this.setHover(null, null);
    this.setCursor('');
  }

  private setHover(nodeId: CharacterId | null, linkId: LinkId | null): void {
    this.deps.nodes.setHovered(nodeId);
    if (this.hoveredLink !== linkId) {
      this.hoveredLink = linkId;
      this.deps.links.setHovered(linkId);
    }
  }

  private setCursor(cursor: string): void {
    this.deps.dom.style.cursor = cursor;
  }

  private cancelPendingClear(): void {
    if (this.pendingClearTimer !== null) {
      clearTimeout(this.pendingClearTimer);
      this.pendingClearTimer = null;
    }
  }

  // ---- rubber band ------------------------------------------------------------

  private createRubberBand(): void {
    this.removeRubberBand();
    const geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const line = new THREE.Line(
      geometry,
      new THREE.LineDashedMaterial({
        color: COLOR_RUBBER_BAND,
        dashSize: 0.2,
        gapSize: 0.12,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      }),
    );
    line.renderOrder = 20;
    line.frustumCulled = false;
    this.deps.scene.add(line);
    this.rubberBand = line;
  }

  private updateRubberBand(sourceId: CharacterId, end: THREE.Vector3): void {
    const line = this.rubberBand;
    const start = this.deps.nodes.positionOf(sourceId);
    if (!line || !start) return;
    line.geometry.setFromPoints([start, end]);
    line.computeLineDistances();
  }

  private removeRubberBand(): void {
    if (!this.rubberBand) return;
    this.deps.scene.remove(this.rubberBand);
    this.rubberBand.geometry.dispose();
    (this.rubberBand.material as THREE.Material).dispose();
    this.rubberBand = null;
  }
}
