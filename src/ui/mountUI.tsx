import { createRoot } from 'react-dom/client';
import type { CharacterMapModel, Vec3 } from '../model';
import type { MountUI, SelectionStore, UIController } from '../app/types';
import { App } from './App';
import { createModelVersionStore, createValueStore } from './stores';
import { stubHostActions, type UIHostActions } from './hostActions';
import './ui.css';

/**
 * Read-only view of the auto-save store's health, threaded in by the app
 * layer so the UI can show the one-time "auto-save inactive" notice
 * (spec 004, contract change 2). The UI never drives auto-save behavior.
 */
export interface AutosaveStatusSource {
  readonly status: 'active' | 'inactive';
  /** Returns an unsubscribe function. Fires on every status transition. */
  subscribeStatus(listener: (status: 'active' | 'inactive') => void): () => void;
}

/**
 * Mounts the React toolbar + side panel into `container`.
 *
 * The optional fourth argument extends the MountUI contract: New/Open need to
 * swap in a whole new document, which the contract's fixed model instance
 * cannot express, so those flows are delegated to the host (see
 * ./hostActions.ts). Without it, a console.warn stub is used, keeping this
 * function assignable to MountUI (asserted below).
 *
 * The optional fifth argument (spec 004) feeds the auto-save status notice;
 * when absent, the UI renders exactly as it does without auto-save.
 */
export function mountUI(
  container: HTMLElement,
  model: CharacterMapModel,
  selection: SelectionStore,
  host?: UIHostActions,
  autosave?: AutosaveStatusSource,
): { controller: UIController; dispose: () => void } {
  const modelStore = createModelVersionStore(model);
  const promptStore = createValueStore<Vec3 | null>(null);
  const errorStore = createValueStore<string | null>(null);

  const root = createRoot(container);
  root.render(
    <App
      model={model}
      selection={selection}
      host={host ?? stubHostActions}
      modelStore={modelStore}
      promptStore={promptStore}
      errorStore={errorStore}
      autosave={autosave}
    />,
  );

  const controller: UIController = {
    promptCreateCharacter(position: Vec3) {
      promptStore.set({ x: position.x, y: position.y, z: position.z });
    },
    showError(message: string) {
      errorStore.set(message);
    },
  };

  return {
    controller,
    dispose: () => {
      root.unmount();
      modelStore.dispose();
    },
  };
}

// Compile-time assertion that mountUI satisfies the app-layer contract.
mountUI satisfies MountUI;
