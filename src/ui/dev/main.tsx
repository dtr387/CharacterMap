/**
 * Dev-only entry (served via /ui-dev.html) to exercise the UI without scene
 * or model branches. Uses the in-memory fake model and a local selection
 * store; host actions actually replace the document by remounting, so the
 * New/Open/Save flows work end to end.
 *
 * Depends only on src/model types and src/app/types.ts (plus src/ui), like
 * the real UI layer — the selection store is reimplemented here rather than
 * imported from src/app.
 */

import type { MapFile, MapFileV1 } from '../../model';
import type { Selection, SelectionStore } from '../../app/types';
import { mountUI, type UIHostActions } from '../index';
import { createFakeModel } from './fakeModel';

function createDevSelectionStore(): SelectionStore {
  let current: Selection = { kind: 'none' };
  const listeners = new Set<(selection: Selection) => void>();
  return {
    get current() {
      return current;
    },
    set(selection: Selection) {
      current = selection;
      for (const listener of [...listeners]) listener(selection);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('ui-dev: missing #root element');
const container: HTMLElement = rootEl;

let dispose: (() => void) | null = null;

function boot(file: MapFile | MapFileV1 | null, seed = false): void {
  dispose?.();
  const model = createFakeModel(file ?? undefined);

  if (seed) {
    // Sample content so link/relations flows are clickable without the scene.
    const alice = model.addCharacter({ name: 'Alice', position: { x: -2, y: 0, z: 0 } });
    const bram = model.addCharacter({ name: 'Bram', position: { x: 2, y: 0, z: 0 } });
    const cora = model.addCharacter({ name: 'Cora', position: { x: 0, y: 2, z: 0 } });
    model.addLink({
      sourceId: alice.id,
      targetId: bram.id,
      typeId: 'rt-love',
      directed: true,
      summaryForward: 'Secretly in love with Bram.',
    });
    model.addLink({
      sourceId: bram.id,
      targetId: alice.id,
      typeId: 'rt-acquaintance',
      directed: true,
      summaryForward: 'Barely remembers Alice from the market.',
    });
    model.addLink({
      sourceId: alice.id,
      targetId: cora.id,
      typeId: 'rt-family',
      directed: false,
      summaryForward: 'Protective older sister.',
      summaryReverse: 'Looks up to Alice.',
    });
    model.markSaved(); // seeded content starts clean, like a loaded file
  }

  const selection = createDevSelectionStore();
  const host: UIHostActions = {
    replaceDocument(next) {
      // Deferred so we never unmount the React root from inside its own event.
      setTimeout(() => boot(next), 0);
    },
    focusCharacter(id) {
      // No scene in this harness; the real app forwards to the SceneController.
      console.log('[ui-dev] focusCharacter', id);
    },
  };
  const mounted = mountUI(container, model, selection, host);
  dispose = mounted.dispose;

  // Console access for flows the scene normally drives, e.g.:
  //   cm.controller.promptCreateCharacter({ x: 0, y: 0, z: 0 })
  //   cm.model.addLink({ ... }); cm.selection.set({ kind: 'link', id: ... })
  (window as unknown as Record<string, unknown>).cm = {
    model,
    selection,
    controller: mounted.controller,
  };
}

boot(null, true);
