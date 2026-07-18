// @vitest-environment jsdom
/**
 * Component tests for the "Add relation" chooser (spec 006 US1, contracts §2):
 *   - lists other characters, excluding the source itself;
 *   - excludes any candidate with which every relation type is already used;
 *   - type-to-filter narrows by name;
 *   - clicking an entry fires onPick(id); Cancel and Escape fire onCancel.
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEmptyMap, type CharacterId, type CharacterMapModel } from '../model';
import { RelationChooser } from './RelationChooser';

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

function names(): string[] {
  return [...document.querySelectorAll('.cm-search-name')].map((el) => el.textContent ?? '');
}

function typeQuery(text: string): void {
  const input = document.querySelector<HTMLInputElement>('.cm-chooser input')!;
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setValue.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Add a link of every relation type between two characters (exhaust the pair). */
function exhaust(model: CharacterMapModel, a: CharacterId, b: CharacterId): void {
  for (const type of model.relationTypes) {
    model.addLink({ sourceId: a, targetId: b, typeId: type.id, directed: false });
  }
}

function makeModel(): {
  model: CharacterMapModel;
  ids: { Alice: CharacterId; Bob: CharacterId; Carol: CharacterId };
} {
  const model = createEmptyMap();
  const add = (name: string, i: number) =>
    model.addCharacter({ name, position: { x: i, y: 0, z: 0 } }).id;
  return {
    model,
    ids: { Alice: add('Alice', 0), Bob: add('Bob', 1), Carol: add('Carol', 2) },
  };
}

describe('RelationChooser (spec 006 US1)', () => {
  it('lists the other characters, excluding the source itself', () => {
    const { model, ids } = makeModel();
    mount(<RelationChooser model={model} sourceId={ids.Alice} onPick={vi.fn()} onCancel={vi.fn()} />);
    expect(names().sort()).toEqual(['Bob', 'Carol']);
    expect(names()).not.toContain('Alice');
  });

  it('excludes a candidate with which every relation type is already used', () => {
    const { model, ids } = makeModel();
    exhaust(model, ids.Alice, ids.Carol);
    mount(<RelationChooser model={model} sourceId={ids.Alice} onPick={vi.fn()} onCancel={vi.fn()} />);
    expect(names()).toEqual(['Bob']);
  });

  it('filters the list by typed name', () => {
    const { model, ids } = makeModel();
    mount(<RelationChooser model={model} sourceId={ids.Alice} onPick={vi.fn()} onCancel={vi.fn()} />);
    typeQuery('car');
    expect(names()).toEqual(['Carol']);
  });

  it('fires onPick with the chosen character id on click', () => {
    const { model, ids } = makeModel();
    const onPick = vi.fn();
    mount(<RelationChooser model={model} sourceId={ids.Alice} onPick={onPick} onCancel={vi.fn()} />);
    typeQuery('bob');
    const entry = document.querySelector<HTMLButtonElement>('.cm-search-entry')!;
    act(() => entry.click());
    expect(onPick).toHaveBeenCalledTimes(1);
    expect(onPick).toHaveBeenCalledWith(ids.Bob);
  });

  it('fires onCancel from the Cancel button and from Escape', () => {
    const { model, ids } = makeModel();
    const onCancel = vi.fn();
    mount(<RelationChooser model={model} sourceId={ids.Alice} onPick={vi.fn()} onCancel={onCancel} />);

    const cancel = document.querySelector<HTMLButtonElement>('.cm-chooser-head .cm-btn')!;
    act(() => cancel.click());
    expect(onCancel).toHaveBeenCalledTimes(1);

    const input = document.querySelector<HTMLInputElement>('.cm-chooser input')!;
    act(() => input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
