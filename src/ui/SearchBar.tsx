import { useState } from 'react';
import { effectiveGlowColor, type CharacterId, type CharacterMapModel } from '../model';
import type { SelectionStore } from '../app/types';
import type { UIHostActions } from './hostActions';
import { rankNameMatches } from './search';

/**
 * Character search bar shown in the side panel while nothing is selected
 * (spec 003, "Character search & focus").
 *
 * From the first typed character a dropdown lists case-insensitive name
 * matches (prefix before substring, alphabetical within rank, capped — see
 * ./search.ts). ArrowUp/ArrowDown move the highlight (wrapping), Enter
 * chooses the highlighted result (or the top one), Escape clears/closes,
 * mouse click chooses. Choosing selects the character (opening their editor)
 * and asks the host to fly the camera to them.
 */
export function SearchBar(props: {
  model: CharacterMapModel;
  selection: SelectionStore;
  host: UIHostActions;
}) {
  const { model, selection, host } = props;
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(-1);

  const open = query.trim().length > 0;
  const results = open ? rankNameMatches(model.characters, query) : [];
  // The model can change under a stale highlight index; treat it as "none".
  const highlight = highlighted >= 0 && highlighted < results.length ? highlighted : -1;

  const choose = (id: CharacterId): void => {
    setQuery('');
    setHighlighted(-1);
    selection.set({ kind: 'character', id });
    host.focusCharacter(id);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (!open) return;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (results.length > 0) setHighlighted((highlight + 1) % results.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (results.length > 0) setHighlighted((highlight - 1 + results.length) % results.length);
        break;
      case 'Enter': {
        const chosen = results[highlight] ?? results[0];
        if (chosen) choose(chosen.id);
        break;
      }
      case 'Escape':
        setQuery('');
        setHighlighted(-1);
        break;
    }
  };

  return (
    <div className="cm-search">
      <input
        type="text"
        role="combobox"
        aria-label="Search characters"
        aria-expanded={open}
        placeholder="Search characters…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setHighlighted(-1);
        }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul className="cm-search-results" role="listbox">
          {results.length === 0 ? (
            <li className="cm-search-empty cm-muted">No matches</li>
          ) : (
            results.map((character, index) => (
              <li key={character.id} role="option" aria-selected={index === highlight}>
                <button
                  className={
                    index === highlight ? 'cm-search-entry cm-search-entry-active' : 'cm-search-entry'
                  }
                  // preventDefault keeps the input focused through the click.
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlighted(index)}
                  onClick={() => choose(character.id)}
                >
                  {character.picture ? (
                    <img className="cm-search-thumb" src={character.picture} alt="" />
                  ) : (
                    <span
                      className="cm-search-thumb cm-search-swatch"
                      style={{ background: effectiveGlowColor(character) }}
                    />
                  )}
                  <span className="cm-search-name">{character.name}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
