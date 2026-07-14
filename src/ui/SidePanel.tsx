import type { CharacterMapModel } from '../model';
import type { Selection, SelectionStore } from '../app/types';
import { CharacterEditor } from './CharacterEditor';
import { LinkEditor } from './LinkEditor';

/** Single side panel following the SelectionStore: node or link, never both. */
export function SidePanel(props: {
  model: CharacterMapModel;
  selection: SelectionStore;
  current: Selection;
}) {
  const { model, selection, current } = props;

  let content;
  if (current.kind === 'character') {
    const character = model.getCharacter(current.id);
    content = character ? (
      <CharacterEditor key={character.id} model={model} selection={selection} character={character} />
    ) : (
      <EmptyState />
    );
  } else if (current.kind === 'link') {
    const link = model.getLink(current.id);
    content = link ? (
      <LinkEditor key={link.id} model={model} selection={selection} link={link} />
    ) : (
      <EmptyState />
    );
  } else {
    content = <EmptyState />;
  }

  return <aside className="cm-panel">{content}</aside>;
}

function EmptyState() {
  return (
    <div className="cm-empty-state">
      <p>Nothing selected.</p>
      <p className="cm-muted">Double-click empty space to add a character.</p>
    </div>
  );
}
