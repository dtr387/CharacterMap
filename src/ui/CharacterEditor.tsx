import { useRef, useState } from 'react';
import {
  effectiveGlowColor,
  GLOW_SIZE_DEFAULT,
  GLOW_SIZE_MAX,
  GLOW_SIZE_MIN,
  STAR_SIZE_DEFAULT,
  STAR_SIZE_MAX,
  STAR_SIZE_MIN,
  type Character,
  type CharacterMapModel,
  type Link,
} from '../model';
import type { SelectionStore } from '../app/types';
import { describeError } from './errors';
import { processPictureFile } from './image';

/** Side-panel editor for the selected character. Keyed by character id. */
export function CharacterEditor(props: {
  model: CharacterMapModel;
  selection: SelectionStore;
  character: Character;
}) {
  const { model, selection, character } = props;

  // Name: local draft committed on blur/Enter so we can block empty names
  // with an inline message instead of writing them to the model.
  const [nameDraft, setNameDraft] = useState(character.name);
  const [nameError, setNameError] = useState<string | null>(null);
  const lastModelName = useRef(character.name);
  if (lastModelName.current !== character.name) {
    // External change (or our own commit echoing back): resync the draft.
    lastModelName.current = character.name;
    setNameDraft(character.name);
    setNameError(null);
  }

  const commitName = () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameError('A name is required.');
      return;
    }
    setNameError(null);
    if (trimmed !== character.name) {
      try {
        model.updateCharacter(character.id, { name: trimmed });
      } catch (error) {
        setNameError(describeError(error));
      }
    }
  };

  // Picture upload/processing.
  const [pictureBusy, setPictureBusy] = useState(false);
  const [pictureError, setPictureError] = useState<string | null>(null);
  const handlePictureFile = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setPictureBusy(true);
    try {
      const dataUri = await processPictureFile(file);
      model.updateCharacter(character.id, { picture: dataUri });
      setPictureError(null);
    } catch (error) {
      setPictureError(describeError(error));
    } finally {
      setPictureBusy(false);
    }
  };

  const handleDelete = () => {
    if (!window.confirm(`Delete "${character.name}" and all of their links?`)) return;
    model.removeCharacter(character.id); // model cascades link removal
    selection.set({ kind: 'none' });
  };

  const links = model.linksFor(character.id);

  return (
    <div className="cm-editor">
      <h2 className="cm-panel-title">Character</h2>

      <label className="cm-field">
        <span>Name</span>
        <input
          type="text"
          value={nameDraft}
          onChange={(e) => {
            setNameDraft(e.target.value);
            if (e.target.value.trim()) setNameError(null);
          }}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
      </label>
      {nameError && <p className="cm-inline-error">{nameError}</p>}

      <label className="cm-field">
        <span>Description</span>
        <textarea
          rows={4}
          value={character.description}
          onChange={(e) => model.updateCharacter(character.id, { description: e.target.value })}
        />
      </label>

      <div className="cm-field">
        <span>Picture</span>
        {character.picture ? (
          <div className="cm-picture-row">
            <img className="cm-picture" src={character.picture} alt={character.name} />
            <button
              className="cm-btn"
              onClick={() => model.updateCharacter(character.id, { picture: undefined })}
            >
              Remove
            </button>
          </div>
        ) : (
          <p className="cm-muted">No picture — default avatar is shown.</p>
        )}
        <input
          type="file"
          accept="image/*"
          disabled={pictureBusy}
          onChange={(e) => {
            void handlePictureFile(e.currentTarget);
          }}
        />
        {pictureBusy && <p className="cm-muted">Processing image…</p>}
        {pictureError && <p className="cm-inline-error">{pictureError}</p>}
      </div>

      {/* Star (spec 002): glow color/size + whole-star size. React's onChange
          on color/range inputs is the native 'input' event, so drags and
          picker moves write to the model live. */}
      <div className="cm-field">
        <span>
          Star{' '}
          <span className={character.glowColor ? 'cm-glow-badge' : 'cm-glow-badge cm-glow-badge-auto'}>
            {character.glowColor ? 'Custom color' : 'Auto color'}
          </span>
        </span>
        <div className="cm-star-row">
          <input
            type="color"
            className="cm-glow-swatch"
            title="Glow color (click to pick)"
            value={effectiveGlowColor(character)}
            onChange={(e) => model.updateCharacter(character.id, { glowColor: e.target.value })}
          />
          <label className="cm-star-slider">
            <span>Glow size ×{(character.glowSize ?? GLOW_SIZE_DEFAULT).toFixed(2)}</span>
            <input
              type="range"
              min={GLOW_SIZE_MIN}
              max={GLOW_SIZE_MAX}
              step={0.05}
              value={character.glowSize ?? GLOW_SIZE_DEFAULT}
              onChange={(e) =>
                model.updateCharacter(character.id, { glowSize: Number(e.target.value) })
              }
            />
          </label>
          <button
            className="cm-btn"
            disabled={character.glowColor === undefined}
            title="Clear the custom color and return to the automatic hue"
            onClick={() => model.updateCharacter(character.id, { glowColor: undefined })}
          >
            Auto
          </button>
        </div>
        <label className="cm-star-slider">
          <span>Star size ×{(character.starSize ?? STAR_SIZE_DEFAULT).toFixed(2)}</span>
          <input
            type="range"
            min={STAR_SIZE_MIN}
            max={STAR_SIZE_MAX}
            step={0.05}
            value={character.starSize ?? STAR_SIZE_DEFAULT}
            onChange={(e) =>
              model.updateCharacter(character.id, { starSize: Number(e.target.value) })
            }
          />
        </label>
      </div>

      <div className="cm-field">
        <span>Relations</span>
        {links.length === 0 ? (
          <p className="cm-muted">No relations yet. Drag from this node's link handle to another node.</p>
        ) : (
          <ul className="cm-relations">
            {links.map((link) => (
              <RelationEntry key={link.id} model={model} selection={selection} character={character} link={link} />
            ))}
          </ul>
        )}
      </div>

      <div className="cm-editor-footer">
        <button className="cm-btn cm-btn-danger" onClick={handleDelete}>
          Delete character
        </button>
      </div>
    </div>
  );
}

function RelationEntry(props: {
  model: CharacterMapModel;
  selection: SelectionStore;
  character: Character;
  link: Link;
}) {
  const { model, selection, character, link } = props;
  const isSource = link.sourceId === character.id;
  const other = model.getCharacter(isSource ? link.targetId : link.sourceId);
  const type = model.getRelationType(link.typeId);
  // Direction arrow relative to this character.
  const arrow = !link.directed ? '↔' : isSource ? '→' : '←';
  // The summary this character authors; a directed link toward this character
  // has no active authored summary (the reverse one is preserved but hidden).
  const authored = isSource ? link.summaryForward : link.directed ? '' : link.summaryReverse;

  return (
    <li>
      <button
        className="cm-relation-entry"
        onClick={() => selection.set({ kind: 'link', id: link.id })}
        title="Edit this link"
      >
        <span className="cm-relation-head">
          <span className="cm-swatch" style={{ background: type?.color ?? '#888' }} />
          <span className="cm-relation-type">{type?.name ?? 'Unknown type'}</span>
          <span className="cm-relation-arrow">{arrow}</span>
          <span className="cm-relation-other">{other?.name ?? 'Unknown'}</span>
        </span>
        {authored ? (
          <span className="cm-relation-summary">{authored}</span>
        ) : (
          <span className="cm-relation-summary cm-muted">—</span>
        )}
      </button>
    </li>
  );
}
