import { useEffect, useRef, useState } from 'react';
import {
  effectiveGlowColor,
  GLOW_SIZE_DEFAULT,
  GLOW_SIZE_MAX,
  GLOW_SIZE_MIN,
  STAR_SIZE_DEFAULT,
  STAR_SIZE_MAX,
  STAR_SIZE_MIN,
  type Character,
  type CharacterId,
  type CharacterMapModel,
  type Link,
} from '../model';
import type { SelectionStore } from '../app/types';
import { createRelationWithDefaults, EXHAUSTED_PAIR_MESSAGE } from '../app/relations';
import { ColorPicker } from './ColorPicker';
import { RelationChooser } from './RelationChooser';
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

  // "Add relation" (spec 006 US1): open a chooser, then create the link with
  // the shared drag defaults and open it beside this character (relationId).
  const [chooserOpen, setChooserOpen] = useState(false);
  const [relationError, setRelationError] = useState<string | null>(null);
  const hasOtherCharacters = model.characters.some((c) => c.id !== character.id);

  const handlePickRelation = (targetId: CharacterId) => {
    const result = createRelationWithDefaults(model, character.id, targetId);
    if (result.ok) {
      setChooserOpen(false);
      setRelationError(null);
      selection.set({ kind: 'character', id: character.id, relationId: result.link.id });
    } else {
      // Defensive: the chooser already excludes exhausted candidates (US1
      // sc.3), so this only fires if the pair filled up between open and pick.
      setRelationError(EXHAUSTED_PAIR_MESSAGE);
    }
  };

  // Star controls popover (spec 003 §4), anchored to the header swatch.
  // Closes on outside click and Escape; the Escape listener runs in the
  // capture phase and stops propagation so it wins over any open modal's
  // bubble-phase Escape handler (popover first, then modals).
  const [starMenuOpen, setStarMenuOpen] = useState(false);
  const starAreaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!starMenuOpen) return;
    const onPointerDown = (e: MouseEvent): void => {
      const area = starAreaRef.current;
      if (area && e.target instanceof Node && !area.contains(e.target)) setStarMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setStarMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, { capture: true });
    };
  }, [starMenuOpen]);

  const links = model.linksFor(character.id);

  return (
    <div className="cm-editor">
      <div className="cm-editor-header" ref={starAreaRef}>
        <h2 className="cm-panel-title">Character</h2>
        {/* Swatch button (spec 005 US2): shows the effective star color and
            only opens the popover — the native color input (and the OS panel
            it floated over the sliders) is retired; picking happens inline
            in the popover via ColorPicker. */}
        <button
          type="button"
          className="cm-header-swatch"
          title="Star color — open star controls"
          aria-label="Star color and controls"
          aria-haspopup="dialog"
          aria-expanded={starMenuOpen}
          onClick={() => setStarMenuOpen(true)}
        >
          <span
            className="cm-header-swatch-fill"
            style={{ background: effectiveGlowColor(character) }}
          />
        </button>
        {starMenuOpen && <StarControlsMenu model={model} character={character} />}
      </div>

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

      <div className="cm-field">
        <span>Relations</span>
        {links.length === 0 ? (
          <p className="cm-muted">No relations yet. Drag from this card's border to another character.</p>
        ) : (
          <ul className="cm-relations">
            {links.map((link) => (
              <RelationEntry key={link.id} model={model} selection={selection} character={character} link={link} />
            ))}
          </ul>
        )}
        {relationError && <p className="cm-inline-error">{relationError}</p>}
        {chooserOpen ? (
          <RelationChooser
            model={model}
            sourceId={character.id}
            onPick={handlePickRelation}
            onCancel={() => setChooserOpen(false)}
          />
        ) : (
          <button
            className="cm-btn cm-add-relation"
            disabled={!hasOtherCharacters}
            title={
              hasOtherCharacters
                ? 'Add a relation to another character'
                : 'Add another character to create a relation'
            }
            onClick={() => {
              setRelationError(null);
              setChooserOpen(true);
            }}
          >
            + Add relation
          </button>
        )}
        {!hasOtherCharacters && (
          <p className="cm-muted">Add another character to create a relation.</p>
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

/**
 * Star controls popover (spec 003 §4, unified per spec 005 US2): inline color
 * picker above the sliders, plus the Default (color) button, glow-size and
 * star-size sliders each with a reset-to-default control, and the
 * custom-vs-default color indication. Everything renders in one flow — the
 * picker never floats over the sliders (FR-004). Every control writes to the
 * model live via updateCharacter (ColorPicker's onChange and React's onChange
 * on range inputs are the native 'input' event, so drags apply immediately).
 */
function StarControlsMenu(props: { model: CharacterMapModel; character: Character }) {
  const { model, character } = props;
  const glowSize = character.glowSize ?? GLOW_SIZE_DEFAULT;
  const starSize = character.starSize ?? STAR_SIZE_DEFAULT;

  return (
    <div className="cm-star-popover" role="dialog" aria-label="Star controls">
      <ColorPicker
        value={effectiveGlowColor(character)}
        onChange={(next) => model.updateCharacter(character.id, { glowColor: next })}
      />

      <div className="cm-star-popover-row">
        <span className={character.glowColor ? 'cm-glow-badge' : 'cm-glow-badge cm-glow-badge-auto'}>
          {character.glowColor ? 'Custom color' : 'Default color'}
        </span>
        <button
          className="cm-btn"
          disabled={character.glowColor === undefined}
          title="Clear the custom color and return to the default hue"
          onClick={() => model.updateCharacter(character.id, { glowColor: undefined })}
        >
          Default
        </button>
      </div>

      <div className="cm-star-popover-row">
        <label className="cm-star-slider">
          <span>Glow size ×{glowSize.toFixed(2)}</span>
          <input
            type="range"
            min={GLOW_SIZE_MIN}
            max={GLOW_SIZE_MAX}
            step={0.05}
            value={glowSize}
            onChange={(e) => model.updateCharacter(character.id, { glowSize: Number(e.target.value) })}
          />
        </label>
        <button
          className="cm-btn cm-star-reset"
          disabled={glowSize === GLOW_SIZE_DEFAULT}
          title="Reset glow size to default"
          aria-label="Reset glow size to default"
          onClick={() => model.updateCharacter(character.id, { glowSize: undefined })}
        >
          ↺
        </button>
      </div>

      <div className="cm-star-popover-row">
        <label className="cm-star-slider">
          <span>Star size ×{starSize.toFixed(2)}</span>
          <input
            type="range"
            min={STAR_SIZE_MIN}
            max={STAR_SIZE_MAX}
            step={0.05}
            value={starSize}
            onChange={(e) => model.updateCharacter(character.id, { starSize: Number(e.target.value) })}
          />
        </label>
        <button
          className="cm-btn cm-star-reset"
          disabled={starSize === STAR_SIZE_DEFAULT}
          title="Reset star size to default"
          aria-label="Reset star size to default"
          onClick={() => model.updateCharacter(character.id, { starSize: undefined })}
        >
          ↺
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
        onClick={() => selection.set({ kind: 'character', id: character.id, relationId: link.id })}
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
