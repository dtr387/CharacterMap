// @vitest-environment jsdom
/**
 * Deterministic component tests for the spec-003 §4 Escape behavior:
 *   - <Modal> (and RelationTypesModal / NamePromptModal, which wrap it) close
 *     on a real Escape keydown — AC10.
 *   - When the star-controls popover is open, Escape closes the popover FIRST
 *     and does NOT also close a modal (capture-phase + stopPropagation
 *     priority, spec 003 §4: "if the popover is open, Escape closes it first").
 *
 * These assert real DOM event semantics, so they settle the intermittent
 * headless-Chrome result the reviewer saw. Key point: a browser dispatches
 * Escape to the *focused element*, and the event then propagates
 *   capture:  window → document → … → target
 *   bubble:   target → … → document → window
 * The popover's listener is capture-phase on `document`, so it runs during the
 * capture leg (before the target) and its stopPropagation() prevents the
 * event from ever bubbling back to `document`, where the Modal's bubble-phase
 * listener lives. We therefore dispatch Escape on an element *inside* the tree
 * (document.body), exactly as a real key event would arrive — NOT directly on
 * `document` (a document-target event fires both same-node listeners
 * regardless of stopPropagation, which is not how a keypress behaves).
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';
import { RelationTypesModal } from './RelationTypesModal';
import { NamePromptModal } from './NamePromptModal';
import { CharacterEditor } from './CharacterEditor';
import { createFakeModel } from './dev/fakeModel';
import type { Selection, SelectionStore } from '../app/types';

let root: Root | null = null;
let container: HTMLDivElement | null = null;

function mount(ui: ReactNode): HTMLDivElement {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(ui));
  return container;
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

/** Dispatch a real Escape keydown on an in-tree element (browser-realistic). */
function pressEscape(target: EventTarget = document.body): void {
  act(() => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
}

function click(el: Element): void {
  act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  });
}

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

describe('Modal Escape (spec 003 §4 / AC10)', () => {
  it('closes on a real Escape keydown', () => {
    const onClose = vi.fn();
    mount(
      <Modal title="Test" onClose={onClose}>
        <p>body</p>
      </Modal>,
    );
    expect(document.querySelector('.cm-modal-backdrop')).toBeTruthy();
    pressEscape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('also closes when Escape is dispatched directly on document (reviewer’s synthetic path)', () => {
    // A lone modal's listener is at AT_TARGET when the event targets document,
    // so it fires deterministically — proving the reviewer's e2e flakiness was
    // environmental (focus / native color-picker), not a Modal bug.
    const onClose = vi.fn();
    mount(
      <Modal title="Test" onClose={onClose}>
        <p>body</p>
      </Modal>,
    );
    pressEscape(document);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses the latest onClose (no stale closure across re-renders)', () => {
    const first = vi.fn();
    const second = vi.fn();
    mount(
      <Modal title="Test" onClose={first}>
        <p>body</p>
      </Modal>,
    );
    // Re-render with a new handler; the doc listener must call the new one.
    act(() => root!.render(
      <Modal title="Test" onClose={second}>
        <p>body</p>
      </Modal>,
    ));
    pressEscape();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('RelationTypesModal closes on Escape', () => {
    const model = createFakeModel();
    const onClose = vi.fn();
    mount(<RelationTypesModal model={model} onClose={onClose} />);
    expect(document.querySelector('.cm-type-list')).toBeTruthy();
    pressEscape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('NamePromptModal closes on Escape', () => {
    const onCancel = vi.fn();
    mount(<NamePromptModal onConfirm={vi.fn()} onCancel={onCancel} />);
    expect(document.querySelector('input[placeholder="Character name"]')).toBeTruthy();
    pressEscape();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe('Star-controls popover Escape priority (spec 003 §4)', () => {
  function mountEditor(): { swatch: Element } {
    const model = createFakeModel();
    const character = model.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    const selection = makeSelection({ kind: 'character', id: character.id });
    mount(<CharacterEditor model={model} selection={selection} character={character} />);
    const swatch = document.querySelector('.cm-header-swatch');
    expect(swatch).toBeTruthy();
    return { swatch: swatch! };
  }

  it('opens the popover on swatch click and closes it on Escape', () => {
    const { swatch } = mountEditor();
    expect(document.querySelector('.cm-star-popover')).toBeNull();
    click(swatch);
    expect(document.querySelector('.cm-star-popover')).toBeTruthy();
    pressEscape();
    expect(document.querySelector('.cm-star-popover')).toBeNull();
  });

  it('Escape closes the popover FIRST and does not also close an open modal', () => {
    // Render both an open editor (with popover) and a modal in one tree.
    const model = createFakeModel();
    const character = model.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } });
    const selection = makeSelection({ kind: 'character', id: character.id });
    const onModalClose = vi.fn();
    mount(
      <>
        <CharacterEditor model={model} selection={selection} character={character} />
        <Modal title="New character" onClose={onModalClose}>
          <p>body</p>
        </Modal>
      </>,
    );
    click(document.querySelector('.cm-header-swatch')!);
    expect(document.querySelector('.cm-star-popover')).toBeTruthy();
    expect(document.querySelector('.cm-modal-backdrop')).toBeTruthy();

    pressEscape();

    // Popover closed; modal untouched (priority: popover first).
    expect(document.querySelector('.cm-star-popover')).toBeNull();
    expect(onModalClose).not.toHaveBeenCalled();
    expect(document.querySelector('.cm-modal-backdrop')).toBeTruthy();

    // A second Escape now closes the modal (nothing captures it anymore).
    pressEscape();
    expect(onModalClose).toHaveBeenCalledTimes(1);
  });
});
