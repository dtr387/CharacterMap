import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Shared modal chrome: backdrop + titled dialog. Backdrop click and Escape
 * close (spec 003 §4). The Escape listener is bubble-phase on document so the
 * star-controls popover — which listens in the capture phase and stops
 * propagation — closes first when both are open.
 */
export function Modal(props: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const onCloseRef = useRef(props.onClose);
  onCloseRef.current = props.onClose;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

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
