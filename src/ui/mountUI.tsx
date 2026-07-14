import { createRoot } from 'react-dom/client';
import type { CharacterMapModel, Vec3 } from '../model';
import type { MountUI, SelectionStore, UIController } from '../app/types';
import { App } from './App';
import { createModelVersionStore, createValueStore } from './stores';
import { stubHostActions, type UIHostActions } from './hostActions';
import './ui.css';

/**
 * Mounts the React toolbar + side panel into `container`.
 *
 * The optional fourth argument extends the MountUI contract: New/Open need to
 * swap in a whole new document, which the contract's fixed model instance
 * cannot express, so those flows are delegated to the host (see
 * ./hostActions.ts). Without it, a console.warn stub is used, keeping this
 * function assignable to MountUI (asserted below).
 */
export function mountUI(
  container: HTMLElement,
  model: CharacterMapModel,
  selection: SelectionStore,
  host?: UIHostActions,
): { controller: UIController; dispose: () => void } {
  const modelStore = createModelVersionStore(model);
  const promptStore = createValueStore<Vec3 | null>(null);

  const root = createRoot(container);
  root.render(
    <App
      model={model}
      selection={selection}
      host={host ?? stubHostActions}
      modelStore={modelStore}
      promptStore={promptStore}
    />,
  );

  const controller: UIController = {
    promptCreateCharacter(position: Vec3) {
      promptStore.set({ x: position.x, y: position.y, z: position.z });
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
