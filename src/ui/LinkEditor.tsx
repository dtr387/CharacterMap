import { useState } from 'react';
import type { CharacterId, CharacterMapModel, Link } from '../model';
import type { SelectionStore } from '../app/types';
import { describeError, modelErrorMessage } from './errors';

/**
 * Side-panel editor for the selected link, keyed by link id. In the paired
 * view (spec 006) this is the relation window:
 * - `pairedCharacterId` is the character currently shown beside it (if any);
 *   dismiss and delete return to that character when present, else clear.
 * - The "Show beside" picker is always present (FR-009a): choosing an endpoint
 *   opens that character beside the relation as the **primary** selection (it
 *   gets the movement gizmo); choosing "None" shows the relation alone.
 */
export function LinkEditor(props: {
  model: CharacterMapModel;
  selection: SelectionStore;
  link: Link;
  pairedCharacterId?: CharacterId;
}) {
  const { model, selection, link, pairedCharacterId } = props;
  const [error, setError] = useState<string | null>(null);

  const source = model.getCharacter(link.sourceId);
  const target = model.getCharacter(link.targetId);
  if (!source || !target) {
    return <p className="cm-muted">This link's characters no longer exist.</p>;
  }

  // Where dismiss/delete return: the paired character if one is open, else
  // nothing selected (US2 sc.4 / US3 sc.3, FR-008).
  const closeRelationWindow = () => {
    selection.set(pairedCharacterId ? { kind: 'character', id: pairedCharacterId } : { kind: 'none' });
  };

  // "Show beside" (FR-009a): choosing an endpoint makes that character the
  // primary selection with this relation open beside it; "None" (undefined)
  // shows the relation window alone.
  const showBeside = (characterId?: CharacterId) => {
    selection.set(
      characterId ? { kind: 'character', id: characterId, relationId: link.id } : { kind: 'link', id: link.id },
    );
  };

  /**
   * Preflight type/direction/endpoint changes with checkLink (ignoring this
   * link itself); on rejection show the inline error and keep the previous
   * value — the controls below are bound to the model, so they simply don't
   * move.
   */
  const tryUpdate = (patch: Partial<Omit<Link, 'id'>>) => {
    const next = { ...link, ...patch };
    const code = model.checkLink(next.sourceId, next.targetId, next.typeId, next.directed, link.id);
    if (code) {
      setError(modelErrorMessage(code));
      return;
    }
    try {
      model.updateLink(link.id, patch);
      setError(null);
    } catch (err) {
      setError(describeError(err));
    }
  };

  const flip = () =>
    tryUpdate({
      sourceId: link.targetId,
      targetId: link.sourceId,
      directed: true,
      // Swap the summaries so each stays with its author.
      summaryForward: link.summaryReverse,
      summaryReverse: link.summaryForward,
    });

  const handleDelete = () => {
    if (!window.confirm('Delete this link?')) return;
    model.removeLink(link.id);
    closeRelationWindow();
  };

  return (
    <div className="cm-editor">
      <div className="cm-editor-header">
        <h2 className="cm-panel-title">Link</h2>
        <button
          type="button"
          className="cm-btn cm-btn-ghost cm-window-dismiss"
          title="Close this relation"
          aria-label="Close this relation"
          onClick={closeRelationWindow}
        >
          ✕
        </button>
      </div>
      <p className="cm-link-heading">
        {source.name} {link.directed ? '→' : '↔'} {target.name}
      </p>

      <div className="cm-field">
        <span>Show beside</span>
        <div className="cm-segmented">
          <button
            className={pairedCharacterId === link.sourceId ? 'cm-btn cm-btn-active' : 'cm-btn'}
            onClick={() => showBeside(link.sourceId)}
          >
            {source.name}
          </button>
          <button
            className={pairedCharacterId === link.targetId ? 'cm-btn cm-btn-active' : 'cm-btn'}
            onClick={() => showBeside(link.targetId)}
          >
            {target.name}
          </button>
          <button
            className={pairedCharacterId === undefined ? 'cm-btn cm-btn-active' : 'cm-btn'}
            onClick={() => showBeside(undefined)}
          >
            None
          </button>
        </div>
      </div>

      <label className="cm-field">
        <span>Relation type</span>
        <select value={link.typeId} onChange={(e) => tryUpdate({ typeId: e.target.value })}>
          {model.relationTypes.map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </select>
      </label>

      <div className="cm-field">
        <span>Direction</span>
        <div className="cm-segmented">
          <button
            className={!link.directed ? 'cm-btn cm-btn-active' : 'cm-btn'}
            onClick={() => tryUpdate({ directed: false })}
          >
            Two-way
          </button>
          <button
            className={link.directed ? 'cm-btn cm-btn-active' : 'cm-btn'}
            onClick={() => tryUpdate({ directed: true })}
          >
            One-way
          </button>
          <button className="cm-btn" onClick={flip} title="Flip to a one-way link in the other direction">
            ⇄ Flip
          </button>
        </div>
      </div>

      {error && <p className="cm-inline-error">{error}</p>}

      <label className="cm-field">
        <span>
          How {source.name} relates to {target.name}
        </span>
        <textarea
          rows={3}
          value={link.summaryForward}
          onChange={(e) => model.updateLink(link.id, { summaryForward: e.target.value })}
        />
      </label>

      {!link.directed && (
        <label className="cm-field">
          <span>
            How {target.name} relates to {source.name}
          </span>
          <textarea
            rows={3}
            value={link.summaryReverse}
            onChange={(e) => model.updateLink(link.id, { summaryReverse: e.target.value })}
          />
        </label>
      )}

      <div className="cm-editor-footer">
        <button className="cm-btn cm-btn-danger" onClick={handleDelete}>
          Delete link
        </button>
      </div>
    </div>
  );
}
