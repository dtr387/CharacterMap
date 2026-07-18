import { useEffect, useRef, useState } from 'react';
import { effectiveGlowColor, type CharacterId, type CharacterMapModel } from '../model';
import { isPairExhausted } from '../app/relations';
import { rankNameMatches } from './search';

/**
 * Searchable character picker for "Add relation" (spec 006 US1, contracts §2).
 * Mirrors the SearchBar interaction but as an inline chooser: the candidate
 * list excludes the source character itself and any character with which every
 * relation type is already used (`isPairExhausted`). Empty query lists all
 * remaining candidates alphabetically; typing filters by name. Picking calls
 * `onPick(targetId)`; Cancel / Escape call `onCancel`.
 *
 * UI-internal — not exported from src/ui/index.ts.
 */
export function RelationChooser(props: {
  model: CharacterMapModel;
  sourceId: CharacterId;
  onPick: (targetId: CharacterId) => void;
  onCancel: () => void;
}) {
  const { model, sourceId, onPick, onCancel } = props;
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus the field when the chooser opens so the user can type immediately.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const candidates = model.characters.filter(
    (c) => c.id !== sourceId && !isPairExhausted(model, sourceId, c.id),
  );
  const q = query.trim();
  const results = q
    ? rankNameMatches(candidates, q)
    : [...candidates].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
      );

  return (
    <div className="cm-chooser" role="dialog" aria-label="Add relation">
      <div className="cm-chooser-head">
        <span className="cm-chooser-title">Add relation to…</span>
        <button
          type="button"
          className="cm-btn cm-btn-ghost"
          onClick={onCancel}
          aria-label="Cancel adding relation"
        >
          Cancel
        </button>
      </div>
      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label="Search characters to add a relation"
        aria-expanded
        placeholder="Search characters…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onCancel();
          } else if (e.key === 'Enter') {
            const top = results[0];
            if (top) onPick(top.id);
          }
        }}
      />
      <ul className="cm-search-results cm-chooser-results" role="listbox">
        {results.length === 0 ? (
          <li className="cm-search-empty cm-muted">
            {candidates.length === 0 ? 'No available characters to link.' : 'No matches'}
          </li>
        ) : (
          results.map((character) => (
            <li key={character.id} role="option" aria-selected={false}>
              <button
                type="button"
                className="cm-search-entry"
                onClick={() => onPick(character.id)}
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
    </div>
  );
}
