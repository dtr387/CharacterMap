/**
 * App entry: wires the three layers per specs/001-core-node-graph.md.
 *
 * - The model is the single source of truth; scene and UI observe it.
 * - New/Open swap in a whole new model instance, so both layers are disposed
 *   and remounted around the swap (the model validates the file *before*
 *   anything is torn down, so a bad file leaves the app untouched).
 * - Scene intents that need cross-layer flows land here: double-click creation
 *   goes to the UI's name prompt; handle-drag link creation gets the spec's
 *   defaults (two-way "Acquaintance", editor opened via selection).
 */

import {
  createEmptyMap,
  loadMap,
  DEFAULT_LINK_TYPE_ID,
  type CharacterId,
  type CharacterMapModel,
} from './model';
import { createSelectionStore } from './app/selection';
import type { SceneActions, SceneController } from './app/types';
import { mountScene } from './scene';
import { mountUI, type UIHostActions } from './ui';
import './app/app.css';

const root = document.getElementById('root');
if (!root) throw new Error('CharacterMap: missing #root element');

const sceneEl = document.createElement('div');
sceneEl.className = 'app-scene';
const hudEl = document.createElement('div');
hudEl.className = 'app-hud';
root.append(sceneEl, hudEl);

const selection = createSelectionStore();

/**
 * Create a link from the scene's handle-drag gesture with the spec defaults:
 * two-way, type "Acquaintance", editor opened by selecting the link. If that
 * exact link already exists, fall back to the first relation type that is
 * still free for this pair rather than failing the gesture.
 */
function createLinkWithDefaults(model: CharacterMapModel, sourceId: CharacterId, targetId: CharacterId): void {
  const candidates = [
    ...new Set([DEFAULT_LINK_TYPE_ID, ...model.relationTypes.map((type) => type.id)]),
  ].filter((typeId) => model.getRelationType(typeId) !== undefined);
  for (const typeId of candidates) {
    if (model.checkLink(sourceId, targetId, typeId, false) !== null) continue;
    const link = model.addLink({ sourceId, targetId, typeId, directed: false });
    selection.set({ kind: 'link', id: link.id });
    return;
  }
  window.alert('These two characters already have a link of every relation type.');
}

let disposeScene: (() => void) | null = null;
let disposeUI: (() => void) | null = null;

function mountAll(model: CharacterMapModel): void {
  // Late-bound scene controller: the UI mounts before the scene (the scene's
  // create-character intent needs the UI controller), so the controller does
  // not exist yet when `host` is built. The host closure reads this ref at
  // call time; it is assigned right after mountScene returns below. A focus
  // request in the gap (impossible via the UI, which only calls it from a
  // user gesture) would be a safe no-op.
  let sceneController: SceneController | null = null;

  const host: UIHostActions = {
    replaceDocument(file) {
      // Validate synchronously so the UI's error banner catches bad files and
      // the current document stays untouched…
      const next = file === null ? createEmptyMap() : loadMap(file);
      // …then defer the swap so the React root is never unmounted from inside
      // its own event handler (same pattern as the UI dev harness).
      setTimeout(() => {
        disposeScene?.();
        disposeUI?.();
        selection.set({ kind: 'none' });
        mountAll(next);
      }, 0);
    },
    focusCharacter(id) {
      sceneController?.focusCharacter(id);
    },
  };

  const ui = mountUI(hudEl, model, selection, host);
  disposeUI = ui.dispose;

  const actions: SceneActions = {
    requestCreateCharacter(position) {
      ui.controller.promptCreateCharacter(position);
    },
    requestCreateLink(sourceId, targetId) {
      createLinkWithDefaults(model, sourceId, targetId);
    },
  };
  const scene = mountScene(sceneEl, model, selection, actions);
  sceneController = scene.controller;
  disposeScene = scene.dispose;

  if (import.meta.env.DEV) {
    // Dev-server-only handle for scripted verification (stripped from builds).
    (window as unknown as Record<string, unknown>).cm = {
      model,
      selection,
      controller: ui.controller,
      sceneController: scene.controller,
    };
  }
}

mountAll(createEmptyMap());
