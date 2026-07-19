import { useEffect, useRef, useState } from 'react';
import type { CharacterMapModel, Vec3 } from '../model';
import type { SelectionStore } from '../app/types';
import type { UIHostActions } from './hostActions';
import type { AutosaveStatusSource } from './mountUI';
import { type ModelVersionStore, type ValueStore, useModelVersion, useSelection, useValueStore } from './stores';
import { Toolbar } from './Toolbar';
import { SidePanel } from './SidePanel';
import { NamePromptModal } from './NamePromptModal';
import { RelationTypesModal } from './RelationTypesModal';
import { describeError } from './errors';
import { performRedo, performUndo } from './undoRedo';

/**
 * Undo/redo shortcuts must not fire while the user is editing text — the
 * browser's native text-editing undo applies there (spec 003).
 */
function isTextEntryFocused(): boolean {
  const el = document.activeElement as HTMLElement | null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

/**
 * Toolbar "Add character" spawns at the orbit target, nudged sideways while a
 * character already sits (nearly) there (spec, Interactions).
 */
function vacantSpawnPosition(model: CharacterMapModel): Vec3 {
  const occupied = (p: Vec3): boolean =>
    model.characters.some(
      (c) => Math.hypot(c.position.x - p.x, c.position.y - p.y, c.position.z - p.z) < 0.5,
    );
  const position = { ...model.camera.target };
  while (occupied(position)) position.x += 1.5;
  return position;
}

export function App(props: {
  model: CharacterMapModel;
  selection: SelectionStore;
  host: UIHostActions;
  modelStore: ModelVersionStore;
  /** Pending new-character prompt position, fed by UIController. */
  promptStore: ValueStore<Vec3 | null>;
  /** Error messages pushed by UIController.showError → the banner (spec 006). */
  errorStore?: ValueStore<string | null>;
  /** Auto-save health for the one-time inactive notice (spec 004); absent in
   * hosts without auto-save (dev harness), where the UI renders as before. */
  autosave?: AutosaveStatusSource;
}) {
  const { model, selection, host, promptStore, errorStore, autosave } = props;
  useModelVersion(props.modelStore); // re-render on every model change
  const current = useSelection(selection);
  const promptPosition = useValueStore(promptStore);

  const [banner, setBanner] = useState<string | null>(null);
  const [typesOpen, setTypesOpen] = useState(false);

  // Errors pushed by UIController.showError (e.g. the scene handle-drag
  // exhausted-pair case, spec 006) surface in the same banner as Toolbar
  // errors, so the existing Dismiss clears them too.
  useEffect(() => {
    if (!errorStore) return;
    return errorStore.subscribe(() => {
      const message = errorStore.get();
      if (message) setBanner(message);
    });
  }, [errorStore]);

  // One-time auto-save notice (spec 004, FR-007/SC-005): shown on the
  // session's first active→inactive transition — or at mount when storage
  // already failed during boot — then never again; recovery is silent.
  const [autosaveNotice, setAutosaveNotice] = useState(false);
  const autosaveNoticeShown = useRef(false);
  useEffect(() => {
    if (!autosave) return;
    const showOnce = () => {
      if (autosaveNoticeShown.current) return;
      autosaveNoticeShown.current = true;
      setAutosaveNotice(true);
    };
    if (autosave.status === 'inactive') showOnce();
    return autosave.subscribeStatus((status) => {
      if (status === 'inactive') showOnce();
    });
  }, [autosave]);

  // Global undo/redo shortcuts (spec 003): Cmd/Ctrl+Z undo,
  // Shift+Cmd/Ctrl+Z and Ctrl+Y redo. Ignored while typing in a text field so
  // native text-editing undo keeps working there.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTextEntryFocused()) return;
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      if (key === 'z') {
        event.preventDefault();
        if (event.shiftKey) performRedo(model, selection);
        else performUndo(model, selection);
      } else if (key === 'y' && event.ctrlKey && !event.metaKey) {
        // Ctrl+Y is the Windows redo idiom (never Cmd+Y = Safari history).
        event.preventDefault();
        performRedo(model, selection);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [model, selection]);

  const handlePromptConfirm = (name: string) => {
    if (!promptPosition) return;
    try {
      const character = model.addCharacter({ name, position: promptPosition });
      selection.set({ kind: 'character', id: character.id });
    } catch (error) {
      setBanner(describeError(error));
    }
    promptStore.set(null);
  };

  return (
    <div className="cm-ui">
      <Toolbar
        model={model}
        selection={selection}
        host={host}
        onError={setBanner}
        onAddCharacter={() => promptStore.set(vacantSpawnPosition(model))}
        onOpenTypes={() => setTypesOpen(true)}
      />
      {banner && (
        <div className="cm-banner" role="alert">
          <span>{banner}</span>
          <button className="cm-btn cm-btn-ghost" onClick={() => setBanner(null)}>
            Dismiss
          </button>
        </div>
      )}
      {autosaveNotice && (
        <div className="cm-autosave-notice" role="status">
          <span>
            Auto-save isn&apos;t working right now, so your map is not being preserved — use
            Save to export it to a file and keep it safe.
          </span>
          <button className="cm-btn cm-btn-ghost" onClick={() => setAutosaveNotice(false)}>
            Dismiss
          </button>
        </div>
      )}
      <SidePanel model={model} selection={selection} current={current} host={host} />
      {typesOpen && <RelationTypesModal model={model} onClose={() => setTypesOpen(false)} />}
      {promptPosition && (
        <NamePromptModal onConfirm={handlePromptConfirm} onCancel={() => promptStore.set(null)} />
      )}
    </div>
  );
}
