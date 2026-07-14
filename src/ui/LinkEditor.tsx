import { useState } from 'react';
import type { CharacterMapModel, Link } from '../model';
import type { SelectionStore } from '../app/types';
import { describeError, modelErrorMessage } from './errors';

/** Side-panel editor for the selected link. Keyed by link id. */
export function LinkEditor(props: {
  model: CharacterMapModel;
  selection: SelectionStore;
  link: Link;
}) {
  const { model, selection, link } = props;
  const [error, setError] = useState<string | null>(null);

  const source = model.getCharacter(link.sourceId);
  const target = model.getCharacter(link.targetId);
  if (!source || !target) {
    return <p className="cm-muted">This link's characters no longer exist.</p>;
  }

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
    selection.set({ kind: 'none' });
  };

  return (
    <div className="cm-editor">
      <h2 className="cm-panel-title">Link</h2>
      <p className="cm-link-heading">
        {source.name} {link.directed ? '→' : '↔'} {target.name}
      </p>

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
