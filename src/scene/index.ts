/**
 * Scene layer entry point. Implements the MountScene contract from
 * src/app/types.ts: mounts a Three.js canvas into the container, renders the
 * model, stays in sync via model.subscribe, mirrors SelectionStore highlights,
 * and reports interactions through selection.set / SceneActions.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { CameraState, ModelEvent } from '../model';
import type { MountScene, SceneController, Selection } from '../app/types';
import {
  COLOR_BACKGROUND,
  FOCUS_DISTANCE_MAX,
  FOCUS_DISTANCE_MIN,
  FOCUS_FLIGHT_MS,
} from './constants';
import { MoveGizmo } from './gizmo';
import { InteractionController } from './interactions';
import { LinkManager } from './links';
import { easeInOutCubic, toVec3, toVector3 } from './math';
import { NodeManager } from './nodes';
import { createStarfield } from './starfield';

function camerasEqual(a: CameraState, b: CameraState): boolean {
  const eps = 1e-6;
  const eq = (u: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }): boolean =>
    Math.abs(u.x - v.x) < eps && Math.abs(u.y - v.y) < eps && Math.abs(u.z - v.z) < eps;
  return eq(a.position, b.position) && eq(a.target, b.target);
}

export const mountScene: MountScene = (container, model, selection, actions) => {
  // ---- renderer / scene / camera --------------------------------------------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(container.clientWidth || 1, container.clientHeight || 1);
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLOR_BACKGROUND);

  // Deep-space backdrop (spec 002): static far-away star points, never in any
  // raycast target list — clicking them is clicking empty space.
  const starfield = createStarfield();
  scene.add(starfield.object);

  const camera = new THREE.PerspectiveCamera(
    60,
    (container.clientWidth || 1) / (container.clientHeight || 1),
    0.1,
    2000,
  );
  const controls = new OrbitControls(camera, renderer.domElement);
  // Camera bindings (spec 005 US3/FR-006): left-drag pans, right-drag orbits,
  // wheel zooms. Node/border/gizmo gestures are unaffected — they disable the
  // controls before OrbitControls sees the pointer (InteractionController runs
  // in the capture phase). OrbitControls' own contextmenu listener suppresses
  // the browser menu for right-drags on the canvas.
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.PAN,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.ROTATE,
  };

  const applyCamera = (state: CameraState): void => {
    camera.position.copy(toVector3(state.position));
    controls.target.copy(toVector3(state.target));
    controls.update();
  };
  applyCamera(model.camera);

  // Persist the camera on interaction end only — never per frame — and only
  // when it actually moved (a swallowed click also fires 'end'). Focus
  // flights reuse the same guard when they finish.
  const persistCameraIfMoved = (): void => {
    const next: CameraState = { position: toVec3(camera.position), target: toVec3(controls.target) };
    if (!camerasEqual(next, model.camera)) model.setCamera(next);
  };
  controls.addEventListener('end', persistCameraIfMoved);

  // ---- focus flight (spec 003, search & focus) --------------------------------
  // Camera position + orbit target fly together over FOCUS_FLIGHT_MS with a
  // cubic ease-in-out, stepped inside the render loop (no per-frame model
  // writes). Any user gesture on the canvas or the controls cancels it; the
  // camera simply stays where the flight left it and OrbitControls' own
  // 'end' event persists whatever the user does next.
  interface Flight {
    fromPosition: THREE.Vector3;
    fromTarget: THREE.Vector3;
    toPosition: THREE.Vector3;
    toTarget: THREE.Vector3;
    startedAt: number;
  }
  let flight: Flight | null = null;

  const cancelFlight = (): void => {
    flight = null;
  };
  // OrbitControls 'start' covers wheel zoom; capture-phase pointerdown covers
  // every drag (including node drags, which disable the controls before
  // OrbitControls sees the event — see InteractionController).
  controls.addEventListener('start', cancelFlight);
  renderer.domElement.addEventListener('pointerdown', cancelFlight, { capture: true });

  const stepFlight = (): void => {
    if (!flight) return;
    const t = (performance.now() - flight.startedAt) / FOCUS_FLIGHT_MS;
    const eased = easeInOutCubic(t);
    camera.position.lerpVectors(flight.fromPosition, flight.toPosition, eased);
    controls.target.lerpVectors(flight.fromTarget, flight.toTarget, eased);
    controls.update();
    if (t >= 1) {
      flight = null;
      persistCameraIfMoved(); // once, on arrival — never per frame
    }
  };

  const controller: SceneController = {
    focusCharacter(id) {
      const character = model.getCharacter(id);
      if (!character) return; // unknown id: safe no-op
      const toTarget = toVector3(character.position);
      // Keep the current view direction; clamp the current distance into a
      // comfortable reading range.
      const offset = camera.position.clone().sub(controls.target);
      if (offset.lengthSq() < 1e-9) offset.set(0, 0, 1); // degenerate view: fall back to +Z
      const distance = THREE.MathUtils.clamp(offset.length(), FOCUS_DISTANCE_MIN, FOCUS_DISTANCE_MAX);
      const toPosition = toTarget.clone().add(offset.normalize().multiplyScalar(distance));
      flight = {
        fromPosition: camera.position.clone(),
        fromTarget: controls.target.clone(),
        toPosition,
        toTarget,
        startedAt: performance.now(),
      };
    },
  };

  // ---- content --------------------------------------------------------------
  const nodes = new NodeManager(scene);
  const links = new LinkManager(scene, model, nodes);

  const buildAll = (): void => {
    nodes.clear();
    for (const character of model.characters) nodes.add(character);
    links.syncAll();
  };
  buildAll();

  // ---- movement gizmo (spec 003) ---------------------------------------------
  const gizmo = new MoveGizmo({
    camera,
    dom: renderer.domElement,
    scene,
    nodes,
    links,
    model,
    onDraggingChanged: (dragging) => {
      // Suppress orbit for the whole gizmo drag; on release only re-enable if
      // no InteractionController gesture owns the pointer (it manages its own
      // re-enable, and orbit must never come back mid-node-drag).
      controls.enabled = dragging ? false : !interactions.gestureActive;
    },
  });

  // ---- selection highlight ----------------------------------------------------
  const applySelection = (sel: Selection): void => {
    // Highlight the pair (spec 006): the character node for a primary
    // character or a link's paired characterId; the link line for a primary
    // link or a character's relationId. Absent companions ⇒ today's single
    // highlight. The gizmo targets the primary character only — a companion
    // character (e.g. a scene-clicked link's endpoint) gets no transform
    // handles, which is intentional (plan.md "Intended asymmetry").
    const characterId = sel.kind === 'character' ? sel.id : sel.kind === 'link' ? sel.characterId ?? null : null;
    const linkId = sel.kind === 'link' ? sel.id : sel.kind === 'character' ? sel.relationId ?? null : null;
    nodes.setSelected(characterId);
    links.setSelected(linkId);
    gizmo.setTarget(sel.kind === 'character' ? sel.id : null);
  };
  applySelection(selection.current);
  const unsubscribeSelection = selection.subscribe(applySelection);

  // ---- model events -----------------------------------------------------------
  const onModelEvent = (event: ModelEvent): void => {
    switch (event.kind) {
      case 'character-added': {
        const character = model.getCharacter(event.id);
        if (character) nodes.add(character);
        break;
      }
      case 'character-updated': {
        const character = model.getCharacter(event.id);
        if (character) {
          nodes.update(character);
          links.onCharacterMoved(event.id);
        }
        break;
      }
      case 'character-removed':
        links.onCharacterRemoved(event.id);
        nodes.remove(event.id);
        gizmo.refresh(); // detach if the gizmo's character was deleted
        break;
      case 'link-added':
      case 'link-updated':
        links.onLinkChanged(event.id);
        break;
      case 'link-removed':
        links.onLinkRemoved(event.id);
        break;
      case 'type-updated':
        links.onTypeUpdated(event.id);
        break;
      case 'type-added':
      case 'type-removed':
        // type-added: nothing rendered yet. type-removed: the model cascades or
        // reassigns its links, which arrive as their own link events.
        break;
      case 'camera-changed':
        // Fired by our own setCamera persistence; the view already matches.
        break;
      case 'document-replaced':
        cancelFlight(); // the flight's destination belongs to the old document
        buildAll();
        applyCamera(model.camera);
        // applySelection re-resolves the gizmo target against the rebuilt
        // nodes (detaching if the selected character no longer exists).
        applySelection(selection.current);
        break;
    }
  };
  const unsubscribeModel = model.subscribe(onModelEvent);

  // ---- interactions -----------------------------------------------------------
  const interactions = new InteractionController({
    dom: renderer.domElement,
    camera,
    controls,
    scene,
    nodes,
    links,
    model,
    selection,
    actions,
    isGizmoActive: () => gizmo.active,
  });

  // ---- resize -------------------------------------------------------------------
  const resize = (): void => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  resize();

  // ---- render loop ----------------------------------------------------------------
  renderer.setAnimationLoop(() => {
    stepFlight();
    nodes.billboardAll(camera);
    renderer.render(scene, camera);
  });

  // ---- dispose ---------------------------------------------------------------------
  const dispose = (): void => {
    cancelFlight();
    renderer.setAnimationLoop(null);
    resizeObserver.disconnect();
    unsubscribeModel();
    unsubscribeSelection();
    interactions.dispose();
    gizmo.dispose();
    renderer.domElement.removeEventListener('pointerdown', cancelFlight, { capture: true });
    controls.removeEventListener('start', cancelFlight);
    controls.removeEventListener('end', persistCameraIfMoved);
    controls.dispose();
    nodes.dispose();
    links.dispose();
    scene.remove(starfield.object);
    starfield.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };

  return { controller, dispose };
};
