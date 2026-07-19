import type { CharacterMapModel } from '../model';
import type { Selection, SelectionStore } from '../app/types';
import type { UIHostActions } from './hostActions';
import { CharacterEditor } from './CharacterEditor';
import { LinkEditor } from './LinkEditor';
import { SearchBar } from './SearchBar';

/**
 * Paired side panel (spec 006). From the extended Selection it resolves up to
 * two windows — a character window and one relation window — and shows them
 * side by side. The character window keeps its right-edge placement; the
 * relation window sits beside it toward the scene. Either is absent when its
 * target is absent or no longer resolves (stale companion id ⇒ no companion,
 * mirroring the pre-006 getCharacter/getLink guards). Nothing resolvable ⇒ the
 * search + empty state, exactly as before.
 */
export function SidePanel(props: {
  model: CharacterMapModel;
  selection: SelectionStore;
  current: Selection;
  host: UIHostActions;
}) {
  const { model, selection, current, host } = props;

  // Derived targets (data-model.md): a character window for a primary
  // character, a relation window for a primary link or a character's paired
  // relationId. A link is only ever shown alone. Absent relationId ⇒ single
  // window as before.
  const characterTargetId = current.kind === 'character' ? current.id : undefined;
  const relationTargetId =
    current.kind === 'link' ? current.id : current.kind === 'character' ? current.relationId : undefined;

  const character = characterTargetId ? model.getCharacter(characterTargetId) : undefined;
  const link = relationTargetId ? model.getLink(relationTargetId) : undefined;

  if (!character && !link) {
    return (
      <aside className="cm-panel">
        <div className="cm-window">
          <EmptyState model={model} selection={selection} host={host} />
        </div>
      </aside>
    );
  }

  return (
    <aside className="cm-panel">
      {link && (
        <div className="cm-window cm-window-relation">
          <LinkEditor
            key={link.id}
            model={model}
            selection={selection}
            link={link}
            pairedCharacterId={character?.id}
          />
        </div>
      )}
      {character && (
        <div className="cm-window cm-window-character">
          <CharacterEditor key={character.id} model={model} selection={selection} character={character} />
        </div>
      )}
    </aside>
  );
}

/**
 * Nothing-selected state: the character search bar (spec 003) above the
 * empty-state hint.
 */
function EmptyState(props: { model: CharacterMapModel; selection: SelectionStore; host: UIHostActions }) {
  return (
    <>
      <SearchBar model={props.model} selection={props.selection} host={props.host} />
      <div className="cm-empty-state">
        <p>Nothing selected.</p>
        <p className="cm-muted">Double-click empty space to add a character.</p>
      </div>
    </>
  );
}
