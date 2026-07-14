import type { ReactNode } from 'react';

/** Shared modal chrome: backdrop + titled dialog. Backdrop click closes. */
export function Modal(props: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className="cm-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <div
        className={props.wide ? 'cm-modal cm-modal-wide' : 'cm-modal'}
        role="dialog"
        aria-label={props.title}
      >
        <div className="cm-modal-header">
          <h2>{props.title}</h2>
          <button className="cm-btn cm-btn-ghost" onClick={props.onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {props.children}
      </div>
    </div>
  );
}
