/**
 * Undo/redo entry points shared by the toolbar buttons and the global
 * keyboard shortcuts (spec 003, "Undo / redo"). Stepping the model emits
 * 'document-replaced', which re-renders the UI and rebuilds the scene; the
 * one piece the model cannot fix itself is a selection now pointing at an
 * entity the restored state no longer contains — clear it here.
 */

import type { CharacterMapModel } from '../model';
import type { SelectionStore } from '../app/types';

export function performUndo(model: CharacterMapModel, selection: SelectionStore): void {
  model.undo();
  clearDanglingSelection(model, selection);
}

export function performRedo(model: CharacterMapModel, selection: SelectionStore): void {
  model.redo();
  clearDanglingSelection(model, selection);
}

function clearDanglingSelection(model: CharacterMapModel, selection: SelectionStore): void {
  const current = selection.current;
  const gone =
    (current.kind === 'character' && !model.getCharacter(current.id)) ||
    (current.kind === 'link' && !model.getLink(current.id));
  if (gone) selection.set({ kind: 'none' });
}
