import type { CharacterMapModel } from '../model';
import type { Selection, SelectionStore } from '../app/types';
import type { UIHostActions } from './hostActions';
import { CharacterEditor } from './CharacterEditor';
import { LinkEditor } from './LinkEditor';
import { SearchBar } from './SearchBar';

/** Single side panel following the SelectionStore: node or link, never both. */
export function SidePanel(props: {
  model: CharacterMapModel;
  selection: SelectionStore;
  current: Selection;
  host: UIHostActions;
}) {
  const { model, selection, current, host } = props;

  const empty = <EmptyState model={model} selection={selection} host={host} />;
  let content;
  if (current.kind === 'character') {
    const character = model.getCharacter(current.id);
    content = character ? (
      <CharacterEditor key={character.id} model={model} selection={selection} character={character} />
    ) : (
      empty
    );
  } else if (current.kind === 'link') {
    const link = model.getLink(current.id);
    content = link ? (
      <LinkEditor key={link.id} model={model} selection={selection} link={link} />
    ) : (
      empty
    );
  } else {
    content = empty;
  }

  return <aside className="cm-panel">{content}</aside>;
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
