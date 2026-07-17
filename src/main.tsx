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
 * - Boot is async (spec 004): the preserved session is restored from the
 *   AutosaveStore before anything mounts; every live model instance is
 *   attached to the store so edits keep being preserved.
 */

import {
  createEmptyMap,
  loadMap,
  DEFAULT_LINK_TYPE_ID,
  type CharacterId,
  type CharacterMapModel,
} from './model';
import { createAutosaveStore } from './app/autosave';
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
const autosave = createAutosaveStore();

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
        // Stop tracking the outgoing document before teardown; mountAll
        // re-attaches the new one, whose immediate snapshot repoints the
        // preserved session (spec 004, FR-004) — the confirmed warning was
        // the point of no return, so no backup of the old map is kept.
        autosave.detach();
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

  // The store doubles as the UI's read-only AutosaveStatusSource (spec 004):
  // the App shows the one-time notice when auto-save goes inactive (FR-007).
  const ui = mountUI(hudEl, model, selection, host, autosave);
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

  // Track this instance: immediate session snapshot, then debounced writes on
  // every change (spec 004). Covers boot, restore, and New/Open swaps alike.
  autosave.attach(model);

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

// "Edit, then immediately close the tab" (FR-003): flush any pending debounced
// write when the page is hidden or unloading. pagehide is the reliable modern
// unload signal; visibilitychange→hidden also covers tab switches (research R2).
window.addEventListener('pagehide', () => autosave.flush());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') autosave.flush();
});

async function boot(): Promise<void> {
  // Best-effort eviction protection (research R3): advisory only, never awaited
  // for boot, result ignored beyond dev logging.
  try {
    void navigator.storage?.persist?.().then((persisted) => {
      if (import.meta.env.DEV) console.info(`[autosave] persistent storage: ${persisted}`);
    });
  } catch {
    // navigator.storage missing or throwing must never block boot
  }

  // Silent session restore (FR-002): a preserved session opens directly; no
  // record or unusable storage falls back to today's empty-map startup.
  const result = await autosave.load();
  mountAll(result.kind === 'restored' ? result.model : createEmptyMap());
}

void boot();
