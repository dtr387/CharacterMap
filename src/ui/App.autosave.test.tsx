// @vitest-environment jsdom
/**
 * Auto-save notice component tests (spec 004, FR-007 / SC-005).
 *
 * The App shows one dismissible, non-blocking notice on the session's first
 * active→inactive transition of the AutosaveStatusSource (or at mount when
 * storage already failed during boot), and never again — recovery is silent.
 * Without a source the UI renders exactly as before.
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App';
import type { AutosaveStatusSource } from './mountUI';
import { createModelVersionStore, createValueStore, type ModelVersionStore } from './stores';
import { stubHostActions } from './hostActions';
import { createFakeModel } from './dev/fakeModel';
import type { Selection, SelectionStore } from '../app/types';
import type { Vec3 } from '../model';

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let modelStore: ModelVersionStore | null = null;

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  modelStore?.dispose();
  root = null;
  container = null;
  modelStore = null;
});

function makeSelection(initial: Selection = { kind: 'none' }): SelectionStore {
  let current = initial;
  const listeners = new Set<(s: Selection) => void>();
  return {
    get current() {
      return current;
    },
    set(s) {
      current = s;
      for (const l of [...listeners]) l(s);
    },
    subscribe(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

/** Controllable AutosaveStatusSource matching the store's transition-only firing. */
function makeStatusSource(initial: 'active' | 'inactive' = 'active') {
  let status = initial;
  const listeners = new Set<(s: 'active' | 'inactive') => void>();
  const source: AutosaveStatusSource = {
    get status() {
      return status;
    },
    subscribeStatus(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    source,
    set(next: 'active' | 'inactive') {
      if (next === status) return;
      status = next;
      act(() => {
        for (const l of [...listeners]) l(next);
      });
    },
  };
}

function mountApp(autosave?: AutosaveStatusSource): void {
  const model = createFakeModel();
  modelStore = createModelVersionStore(model);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root!.render(
      <App
        model={model}
        selection={makeSelection()}
        host={stubHostActions}
        modelStore={modelStore!}
        promptStore={createValueStore<Vec3 | null>(null)}
        autosave={autosave}
      />,
    ),
  );
}

const notice = () => document.querySelector('.cm-autosave-notice');

function click(el: Element): void {
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
}

describe('auto-save notice (spec 004, FR-007 / SC-005)', () => {
  it('is absent entirely when no status source is passed', () => {
    mountApp();
    expect(notice()).toBeNull();
  });

  it('stays hidden while auto-save is active', () => {
    const status = makeStatusSource('active');
    mountApp(status.source);
    expect(notice()).toBeNull();
  });

  it('appears once on the first active→inactive transition and recommends export', () => {
    const status = makeStatusSource('active');
    mountApp(status.source);
    status.set('inactive');
    expect(notice()).toBeTruthy();
    expect(notice()!.textContent).toContain('export');
    expect(document.querySelectorAll('.cm-autosave-notice')).toHaveLength(1);
  });

  it('appears at mount when storage already failed during boot', () => {
    const status = makeStatusSource('inactive');
    mountApp(status.source);
    expect(notice()).toBeTruthy();
  });

  it('does not block the rest of the UI (toolbar still works while shown)', () => {
    const status = makeStatusSource('active');
    mountApp(status.source);
    status.set('inactive');
    expect(notice()).toBeTruthy();
    expect(notice()!.getAttribute('role')).toBe('status'); // polite, not an alert
    const addButton = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Add character',
    );
    expect(addButton).toBeTruthy();
    click(addButton!);
    expect(document.querySelector('input[placeholder="Character name"]')).toBeTruthy();
  });

  it('is dismissible, and never re-appears after recovery and a second failure', () => {
    const status = makeStatusSource('active');
    mountApp(status.source);
    status.set('inactive');
    const dismiss = [...notice()!.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Dismiss',
    );
    expect(dismiss).toBeTruthy();
    click(dismiss!);
    expect(notice()).toBeNull();

    status.set('active'); // silent recovery (US3 scenario 3)
    expect(notice()).toBeNull();
    status.set('inactive'); // second failure in the same session: no repeat (SC-005)
    expect(notice()).toBeNull();
  });
});
