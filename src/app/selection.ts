import type { Selection, SelectionStore } from './types';

export function createSelectionStore(): SelectionStore {
  let current: Selection = { kind: 'none' };
  const listeners = new Set<(selection: Selection) => void>();
  return {
    get current() {
      return current;
    },
    set(selection: Selection) {
      current = selection;
      for (const listener of listeners) listener(selection);
    },
    subscribe(listener: (selection: Selection) => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
