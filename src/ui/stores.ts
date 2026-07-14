/**
 * Small external-store adapters so React components can follow the model and
 * selection via useSyncExternalStore. Granular model events carry entity ids,
 * but at this scale a single version counter (invalidate everything) is
 * sufficient and much simpler; components re-read what they need from the
 * model on each render.
 */

import { useCallback, useSyncExternalStore } from 'react';
import type { CharacterMapModel } from '../model';
import type { Selection, SelectionStore } from '../app/types';

export interface ModelVersionStore {
  subscribe(onChange: () => void): () => void;
  getSnapshot(): number;
  /** Detach from the model (called from mountUI's dispose). */
  dispose(): void;
}

export function createModelVersionStore(model: CharacterMapModel): ModelVersionStore {
  let version = 0;
  const listeners = new Set<() => void>();
  const unsubscribe = model.subscribe(() => {
    version++;
    for (const listener of [...listeners]) listener();
  });
  return {
    subscribe(onChange) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
    getSnapshot: () => version,
    dispose: unsubscribe,
  };
}

export function useModelVersion(store: ModelVersionStore): number {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

export function useSelection(selection: SelectionStore): Selection {
  const subscribe = useCallback(
    (onChange: () => void) => selection.subscribe(() => onChange()),
    [selection],
  );
  return useSyncExternalStore(subscribe, () => selection.current);
}

/** Tiny observable box, used to feed imperative controller calls into React. */
export interface ValueStore<T> {
  get(): T;
  set(value: T): void;
  subscribe(onChange: () => void): () => void;
}

export function createValueStore<T>(initial: T): ValueStore<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next) {
      value = next;
      for (const listener of [...listeners]) listener();
    },
    subscribe(onChange) {
      listeners.add(onChange);
      return () => {
        listeners.delete(onChange);
      };
    },
  };
}

export function useValueStore<T>(store: ValueStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.get);
}
