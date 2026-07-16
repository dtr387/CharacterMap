import { useReducer, useRef } from 'react';
import type { CharacterMapModel } from '../model';
import type { SelectionStore } from '../app/types';
import type { UIHostActions } from './hostActions';
import { describeError } from './errors';
import { parseMapFile, saveMapToDownload } from './persistence';
import { performRedo, performUndo } from './undoRedo';

const UNSAVED_WARNING = 'You have unsaved changes. Discard them?';

export function Toolbar(props: {
  model: CharacterMapModel;
  selection: SelectionStore;
  host: UIHostActions;
  /** Show (or clear, with null) the app-level error banner. */
  onError: (message: string | null) => void;
  onAddCharacter: () => void;
  onOpenTypes: () => void;
}) {
  const { model, selection, host, onError } = props;
  const fileInputRef = useRef<HTMLInputElement>(null);
  // markSaved() clears model.dirty without a model event, so nudge a re-render
  // after Save to refresh the unsaved-changes indicator.
  const [, bump] = useReducer((n: number) => n + 1, 0);

  const confirmDiscard = () => !model.dirty || window.confirm(UNSAVED_WARNING);

  const handleNew = () => {
    if (!confirmDiscard()) return;
    try {
      host.replaceDocument(null);
      selection.set({ kind: 'none' });
      onError(null);
    } catch (error) {
      onError(describeError(error));
    }
  };

  const handleOpenClick = () => {
    if (!confirmDiscard()) return;
    fileInputRef.current?.click();
  };

  const handleFilePicked = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = ''; // allow re-opening the same file later
    if (!file) return;
    const text = await file.text();
    const parsed = parseMapFile(text);
    if (!parsed.ok) {
      onError(parsed.error); // current map untouched
      return;
    }
    try {
      host.replaceDocument(parsed.file);
      selection.set({ kind: 'none' });
      onError(null);
    } catch (error) {
      // Host-side validation (loadMap) rejected the file; map untouched.
      onError(describeError(error));
    }
  };

  const handleSave = () => {
    try {
      saveMapToDownload(model);
      onError(null);
    } catch (error) {
      onError(describeError(error));
    }
    bump();
  };

  return (
    <div className="cm-toolbar">
      <span className="cm-toolbar-title">CharacterMap</span>
      <button className="cm-btn" onClick={handleNew}>
        New
      </button>
      <button className="cm-btn" onClick={handleOpenClick}>
        Open
      </button>
      <button className="cm-btn" onClick={handleSave} title={model.dirty ? 'Unsaved changes' : 'Saved'}>
        Save{model.dirty ? ' •' : ''}
      </button>
      <span className="cm-toolbar-sep" />
      <button
        className="cm-btn"
        onClick={() => performUndo(model, selection)}
        disabled={!model.canUndo}
        title="Undo (Ctrl/Cmd+Z)"
      >
        Undo
      </button>
      <button
        className="cm-btn"
        onClick={() => performRedo(model, selection)}
        disabled={!model.canRedo}
        title="Redo (Shift+Ctrl/Cmd+Z, Ctrl+Y)"
      >
        Redo
      </button>
      <span className="cm-toolbar-sep" />
      <button className="cm-btn" onClick={props.onAddCharacter}>
        Add character
      </button>
      <button className="cm-btn" onClick={props.onOpenTypes}>
        Relation types
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={(e) => {
          void handleFilePicked(e.currentTarget);
        }}
      />
    </div>
  );
}
