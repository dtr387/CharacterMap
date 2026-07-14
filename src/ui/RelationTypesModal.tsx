import { useRef, useState } from 'react';
import type { CharacterMapModel, LineStyle, RelationType, RelationTypeId } from '../model';
import { Modal } from './Modal';
import { describeError } from './errors';

const LINE_STYLES: readonly LineStyle[] = ['solid', 'dashed', 'dotted'];

/**
 * Relation types manager (toolbar → "Relation types"). Inline edits go
 * straight to the model, so links restyle live via model events. Deleting a
 * type that links still use opens a disposition step: reassign to another
 * type, or cascade-delete those links (with confirm) — wired to
 * model.removeRelationType dispositions.
 */
export function RelationTypesModal(props: { model: CharacterMapModel; onClose: () => void }) {
  const { model } = props;
  const [deletingId, setDeletingId] = useState<RelationTypeId | null>(null);

  // Create form state.
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState('#4c8dff');
  const [newStyle, setNewStyle] = useState<LineStyle>('solid');
  const [createError, setCreateError] = useState<string | null>(null);

  const usageCount = (id: RelationTypeId) => model.links.filter((l) => l.typeId === id).length;

  const handleCreate = () => {
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError('A name is required.');
      return;
    }
    try {
      model.addRelationType({ name: trimmed, color: newColor, lineStyle: newStyle });
      setNewName('');
      setCreateError(null);
    } catch (error) {
      setCreateError(describeError(error));
    }
  };

  const handleDeleteClick = (type: RelationType) => {
    const uses = usageCount(type.id);
    if (uses === 0) {
      if (window.confirm(`Delete relation type "${type.name}"?`)) {
        model.removeRelationType(type.id);
        if (deletingId === type.id) setDeletingId(null);
      }
      return;
    }
    setDeletingId(type.id);
  };

  const deletingType = deletingId === null ? undefined : model.getRelationType(deletingId);

  return (
    <Modal title="Relation types" onClose={props.onClose} wide>
      <ul className="cm-type-list">
        {model.relationTypes.map((type) => (
          <TypeRow
            key={type.id}
            model={model}
            type={type}
            usage={usageCount(type.id)}
            onDelete={() => handleDeleteClick(type)}
          />
        ))}
      </ul>

      {deletingType && (
        <DeleteDisposition
          model={model}
          type={deletingType}
          usage={usageCount(deletingType.id)}
          onDone={() => setDeletingId(null)}
        />
      )}

      <div className="cm-type-create">
        <h3>New type</h3>
        <div className="cm-type-create-row">
          <input
            type="text"
            placeholder="Name"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (e.target.value.trim()) setCreateError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreate();
            }}
          />
          <input
            type="color"
            value={newColor}
            title="Color"
            onChange={(e) => setNewColor(e.target.value)}
          />
          <select value={newStyle} onChange={(e) => setNewStyle(e.target.value as LineStyle)}>
            {LINE_STYLES.map((style) => (
              <option key={style} value={style}>
                {style}
              </option>
            ))}
          </select>
          <button className="cm-btn cm-btn-primary" onClick={handleCreate}>
            Add
          </button>
        </div>
        {createError && <p className="cm-inline-error">{createError}</p>}
      </div>
    </Modal>
  );
}

function TypeRow(props: {
  model: CharacterMapModel;
  type: RelationType;
  usage: number;
  onDelete: () => void;
}) {
  const { model, type } = props;
  const [nameDraft, setNameDraft] = useState(type.name);
  const [nameError, setNameError] = useState<string | null>(null);
  const lastModelName = useRef(type.name);
  if (lastModelName.current !== type.name) {
    lastModelName.current = type.name;
    setNameDraft(type.name);
    setNameError(null);
  }

  const commitName = () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameError('A name is required.');
      return;
    }
    setNameError(null);
    if (trimmed !== type.name) {
      try {
        model.updateRelationType(type.id, { name: trimmed });
      } catch (error) {
        setNameError(describeError(error));
      }
    }
  };

  return (
    <li className="cm-type-row">
      <span
        className="cm-line-preview"
        style={{ borderTopColor: type.color, borderTopStyle: type.lineStyle }}
      />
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
      <input
        type="color"
        value={type.color}
        title="Color"
        onChange={(e) => model.updateRelationType(type.id, { color: e.target.value })}
      />
      <select
        value={type.lineStyle}
        onChange={(e) => model.updateRelationType(type.id, { lineStyle: e.target.value as LineStyle })}
      >
        {LINE_STYLES.map((style) => (
          <option key={style} value={style}>
            {style}
          </option>
        ))}
      </select>
      <span className="cm-muted cm-type-usage">
        {props.usage === 1 ? '1 link' : `${props.usage} links`}
      </span>
      <button className="cm-btn cm-btn-danger" onClick={props.onDelete}>
        Delete
      </button>
      {nameError && <p className="cm-inline-error cm-type-row-error">{nameError}</p>}
    </li>
  );
}

function DeleteDisposition(props: {
  model: CharacterMapModel;
  type: RelationType;
  usage: number;
  onDone: () => void;
}) {
  const { model, type } = props;
  const others = model.relationTypes.filter((t) => t.id !== type.id);
  const [reassignTo, setReassignTo] = useState<RelationTypeId>(others[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleReassign = () => {
    if (!reassignTo) return;
    try {
      model.removeRelationType(type.id, { mode: 'reassign', toTypeId: reassignTo });
      props.onDone();
    } catch (err) {
      // e.g. 'duplicate-link' when a reassigned link would collide.
      setError(describeError(err));
    }
  };

  const handleCascade = () => {
    const n = props.usage;
    if (!window.confirm(`Delete ${n === 1 ? '1 link' : `${n} links`} using "${type.name}"?`)) return;
    try {
      model.removeRelationType(type.id, { mode: 'cascade' });
      props.onDone();
    } catch (err) {
      setError(describeError(err));
    }
  };

  return (
    <div className="cm-disposition">
      <p>
        <strong>{props.usage === 1 ? '1 link uses' : `${props.usage} links use`}</strong> “{type.name}
        ”. Reassign those links to another type, or delete them.
      </p>
      {others.length > 0 && (
        <div className="cm-disposition-row">
          <select value={reassignTo} onChange={(e) => setReassignTo(e.target.value)}>
            {others.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button className="cm-btn cm-btn-primary" onClick={handleReassign}>
            Reassign links
          </button>
        </div>
      )}
      <div className="cm-disposition-row">
        <button className="cm-btn cm-btn-danger" onClick={handleCascade}>
          Delete those links
        </button>
        <button className="cm-btn" onClick={props.onDone}>
          Cancel
        </button>
      </div>
      {error && <p className="cm-inline-error">{error}</p>}
    </div>
  );
}
