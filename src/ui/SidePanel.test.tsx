// @vitest-environment jsdom
/**
 * Paired side-panel tests (spec 006 US2/US3).
 *
 * The panel resolves up to two windows from the extended Selection. A Harness
 * mirrors what the App does — re-render on model changes (useModelVersion) and
 * on selection changes (useSelection) — so these exercise the real wiring:
 *   - a character + relationId selection renders both windows with distinct
 *     content;
 *   - a stale relationId renders as no companion (character window only);
 *   - a single model edit updates BOTH mounted windows (FR-007 live sync).
 * Swap / switch-character / clear transitions live in the US3 section below.
 */

import { act, useEffect, useReducer, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { createEmptyMap, type CharacterId, type CharacterMapModel, type LinkId } from '../model';
import { createSelectionStore } from '../app/selection';
import type { SelectionStore } from '../app/types';
import { stubHostActions } from './hostActions';
import { SidePanel } from './SidePanel';

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

/** Mirrors App: re-render on model + selection changes so children stay live. */
function Harness(props: { model: CharacterMapModel; selection: SelectionStore }) {
  const [, force] = useReducer((n: number) => n + 1, 0);
  const [current, setCurrent] = useState(props.selection.current);
  useEffect(() => props.model.subscribe(() => force()), [props.model]);
  useEffect(() => props.selection.subscribe(setCurrent), [props.selection]);
  return (
    <SidePanel model={props.model} selection={props.selection} current={current} host={stubHostActions} />
  );
}

function mount(model: CharacterMapModel, selection: SelectionStore): void {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<Harness model={model} selection={selection} />));
}

function scene(): {
  model: CharacterMapModel;
  alice: CharacterId;
  bob: CharacterId;
  link: LinkId;
} {
  const model = createEmptyMap();
  const alice = model.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } }).id;
  const bob = model.addCharacter({ name: 'Bob', position: { x: 1, y: 0, z: 0 } }).id;
  const link = model.addLink({ sourceId: alice, targetId: bob, typeId: 'rt-friend', directed: false }).id;
  return { model, alice, bob, link };
}

const characterName = () =>
  document.querySelector<HTMLInputElement>('.cm-window-character input[type="text"]')?.value;
const linkHeading = () =>
  document.querySelector('.cm-window-relation .cm-link-heading')?.textContent ?? '';

describe('SidePanel paired view (spec 006 US2)', () => {
  it('renders both windows with distinct content for a character + relationId selection', () => {
    const { model, alice, link } = scene();
    const selection = createSelectionStore();
    selection.set({ kind: 'character', id: alice, relationId: link });
    mount(model, selection);

    expect(document.querySelector('.cm-window-character')).toBeTruthy();
    expect(document.querySelector('.cm-window-relation')).toBeTruthy();
    expect(characterName()).toBe('Alice');
    expect(linkHeading()).toContain('Alice');
    expect(linkHeading()).toContain('Bob');
  });

  it('renders a stale relationId as no companion (character window only)', () => {
    const { model, alice } = scene();
    const selection = createSelectionStore();
    selection.set({ kind: 'character', id: alice, relationId: 'lnk-does-not-exist' as LinkId });
    mount(model, selection);

    expect(document.querySelector('.cm-window-character')).toBeTruthy();
    expect(document.querySelector('.cm-window-relation')).toBeNull();
  });

  it('updates both windows from a single model edit while both are open (FR-007)', () => {
    const { model, alice, link } = scene();
    const selection = createSelectionStore();
    selection.set({ kind: 'character', id: alice, relationId: link });
    mount(model, selection);

    act(() => model.updateCharacter(alice, { name: 'Alicia' }));

    // Character window's name field AND the relation window's heading both
    // reflect the one edit — proving both mounted editors re-render live.
    expect(characterName()).toBe('Alicia');
    expect(linkHeading()).toContain('Alicia');
  });
});

describe('SidePanel swap / close transitions (spec 006 US3)', () => {
  it('swap replaces only the relation window; the character window is unchanged', () => {
    const { model, alice, link } = scene();
    const carol = model.addCharacter({ name: 'Carol', position: { x: 2, y: 0, z: 0 } }).id;
    const linkAC = model.addLink({ sourceId: alice, targetId: carol, typeId: 'rt-rival', directed: false }).id;
    const selection = createSelectionStore();
    selection.set({ kind: 'character', id: alice, relationId: link }); // Alice ↔ Bob
    mount(model, selection);
    expect(linkHeading()).toContain('Bob');

    act(() => selection.set({ kind: 'character', id: alice, relationId: linkAC })); // → Alice ↔ Carol
    expect(characterName()).toBe('Alice'); // character window untouched
    expect(linkHeading()).toContain('Carol');
    expect(linkHeading()).not.toContain('Bob');
    expect(document.querySelectorAll('.cm-window-relation')).toHaveLength(1); // only one
  });

  it('switching character drops the companion relation window', () => {
    const { model, alice, bob, link } = scene();
    const selection = createSelectionStore();
    selection.set({ kind: 'character', id: alice, relationId: link });
    mount(model, selection);
    expect(document.querySelector('.cm-window-relation')).toBeTruthy();

    act(() => selection.set({ kind: 'character', id: bob }));
    expect(characterName()).toBe('Bob');
    expect(document.querySelector('.cm-window-relation')).toBeNull();
  });

  it('clearing the selection closes both windows', () => {
    const { model, alice, link } = scene();
    const selection = createSelectionStore();
    selection.set({ kind: 'character', id: alice, relationId: link });
    mount(model, selection);

    act(() => selection.set({ kind: 'none' }));
    expect(document.querySelector('.cm-window-character')).toBeNull();
    expect(document.querySelector('.cm-window-relation')).toBeNull();
    expect(document.querySelector('.cm-empty-state')).toBeTruthy();
  });

  it('a now-invalid companion (undo of an add-relation) renders as no companion', () => {
    const { model, alice, link } = scene();
    const selection = createSelectionStore();
    selection.set({ kind: 'character', id: alice, relationId: link });
    mount(model, selection);
    expect(document.querySelector('.cm-window-relation')).toBeTruthy();

    // Undo of the add removes the link while the selection still names it.
    act(() => model.removeLink(link));
    expect(document.querySelector('.cm-window-relation')).toBeNull();
    expect(document.querySelector('.cm-window-character')).toBeTruthy();
  });
});
