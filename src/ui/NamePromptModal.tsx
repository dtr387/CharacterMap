import { useState } from 'react';
import { Modal } from './Modal';

/**
 * New-character name prompt (UIController.promptCreateCharacter and toolbar
 * "Add character"). Confirm requires a trimmed non-empty name; cancel creates
 * nothing (spec, Interactions: cancelling the prompt discards the node).
 */
export function NamePromptModal(props: {
  onConfirm: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const confirm = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('A name is required.');
      return;
    }
    props.onConfirm(trimmed);
  };

  return (
    <Modal title="New character" onClose={props.onCancel}>
      <label className="cm-field">
        <span>Name</span>
        <input
          type="text"
          value={name}
          autoFocus
          placeholder="Character name"
          onChange={(e) => {
            setName(e.target.value);
            if (e.target.value.trim()) setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') confirm();
            if (e.key === 'Escape') props.onCancel();
          }}
        />
      </label>
      {error && <p className="cm-inline-error">{error}</p>}
      <div className="cm-modal-actions">
        <button className="cm-btn" onClick={props.onCancel}>
          Cancel
        </button>
        <button className="cm-btn cm-btn-primary" onClick={confirm}>
          Create
        </button>
      </div>
    </Modal>
  );
}
