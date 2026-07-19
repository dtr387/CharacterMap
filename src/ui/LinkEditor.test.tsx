// @vitest-environment jsdom
/**
 * LinkEditor tests for the paired-view additions (spec 006 US2 / FR-009a):
 *   - the "Show beside" picker is always present; choosing an endpoint opens
 *     that character as the primary selection (with the relation beside it),
 *     and "None" shows the relation alone;
 *   - dismiss closes the relation window, preserving the link, returning to the
 *     paired character when present else nothing selected;
 *   - delete removes the link and returns to the paired character when present,
 *     else nothing selected (FR-008).
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEmptyMap, type CharacterId, type CharacterMapModel, type Link } from '../model';
import { createSelectionStore } from '../app/selection';
import type { SelectionStore } from '../app/types';
import { LinkEditor } from './LinkEditor';

let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
});

function scene(): {
  model: CharacterMapModel;
  alice: CharacterId;
  bob: CharacterId;
  link: Link;
} {
  const model = createEmptyMap();
  const alice = model.addCharacter({ name: 'Alice', position: { x: 0, y: 0, z: 0 } }).id;
  const bob = model.addCharacter({ name: 'Bob', position: { x: 1, y: 0, z: 0 } }).id;
  const link = model.addLink({ sourceId: alice, targetId: bob, typeId: 'rt-friend', directed: false });
  return { model, alice, bob, link };
}

function render(
  model: CharacterMapModel,
  selection: SelectionStore,
  link: Link,
  extra: { pairedCharacterId?: CharacterId } = {},
): void {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() =>
    root!.render(<LinkEditor model={model} selection={selection} link={link} {...extra} />),
  );
}

/** Find a button by its trimmed text content. */
function button(text: string): HTMLButtonElement {
  const el = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
  expect(el, `button "${text}"`).toBeTruthy();
  return el as HTMLButtonElement;
}

describe('LinkEditor "Show beside" picker (spec 006 FR-009a)', () => {
  it('is always shown, however the relation was opened', () => {
    const { model, alice, link } = scene();
    const selection = createSelectionStore();

    render(model, selection, link, { pairedCharacterId: alice }); // opened beside a character
    expect(document.body.textContent).toContain('Show beside');

    act(() => root!.unmount());
    render(model, selection, link, {}); // relation alone (e.g. scene-clicked)
    expect(document.body.textContent).toContain('Show beside');
  });

  it('choosing an endpoint opens that character as the primary selection', () => {
    const { model, alice, bob, link } = scene();
    const selection = createSelectionStore();
    render(model, selection, link, {});

    act(() => button('Alice').click());
    expect(selection.current).toEqual({ kind: 'character', id: alice, relationId: link.id });

    act(() => button('Bob').click());
    expect(selection.current).toEqual({ kind: 'character', id: bob, relationId: link.id });
  });

  it('choosing None shows the relation alone', () => {
    const { model, alice, link } = scene();
    const selection = createSelectionStore();
    render(model, selection, link, { pairedCharacterId: alice });

    act(() => button('None').click());
    expect(selection.current).toEqual({ kind: 'link', id: link.id });
  });
});

describe('LinkEditor dismiss & delete (spec 006 US2 sc.4 / FR-008)', () => {
  it('dismiss closes the relation window and preserves the link', () => {
    const { model, alice, link } = scene();
    const selection = createSelectionStore();
    render(model, selection, link, { pairedCharacterId: alice });

    act(() => button('✕').click());
    expect(selection.current).toEqual({ kind: 'character', id: alice });
    expect(model.getLink(link.id)).toBeDefined();
  });

  it('delete removes the link and returns to the paired character when present', () => {
    const { model, alice, link } = scene();
    const selection = createSelectionStore();
    render(model, selection, link, { pairedCharacterId: alice });

    act(() => button('Delete link').click());
    expect(selection.current).toEqual({ kind: 'character', id: alice });
    expect(model.getLink(link.id)).toBeUndefined();
  });

  it('delete returns to nothing selected when there is no paired character', () => {
    const { model, link } = scene();
    const selection = createSelectionStore();
    render(model, selection, link, {});

    act(() => button('Delete link').click());
    expect(selection.current).toEqual({ kind: 'none' });
    expect(model.getLink(link.id)).toBeUndefined();
  });
});
