import { useState } from 'react';
import type { CharacterMapModel, Vec3 } from '../model';
import type { SelectionStore } from '../app/types';
import type { UIHostActions } from './hostActions';
import { type ModelVersionStore, type ValueStore, useModelVersion, useSelection, useValueStore } from './stores';
import { Toolbar } from './Toolbar';
import { SidePanel } from './SidePanel';
import { NamePromptModal } from './NamePromptModal';
import { RelationTypesModal } from './RelationTypesModal';
import { describeError } from './errors';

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
}) {
  const { model, selection, host, promptStore } = props;
  useModelVersion(props.modelStore); // re-render on every model change
  const current = useSelection(selection);
  const promptPosition = useValueStore(promptStore);

  const [banner, setBanner] = useState<string | null>(null);
  const [typesOpen, setTypesOpen] = useState(false);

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
      <SidePanel model={model} selection={selection} current={current} />
      {typesOpen && <RelationTypesModal model={model} onClose={() => setTypesOpen(false)} />}
      {promptPosition && (
        <NamePromptModal onConfirm={handlePromptConfirm} onCancel={() => promptStore.set(null)} />
      )}
    </div>
  );
}
