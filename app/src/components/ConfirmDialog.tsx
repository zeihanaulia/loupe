import { useEffect, useRef } from "react";
import { usePrompt } from "../store/promptStore";

/**
 * In-app two-button confirm (DESIGN-SYSTEM §6.9). Used for the window-close
 * flow: a native alert issued inside a close event can render behind the
 * window (or deadlock against another dialog), which made Loupe impossible
 * to close. The close is cancelled first, so this webview modal is always
visible and answerable.
 */
export function ConfirmDialog() {
  const message = usePrompt((s) => s.confirmMessage);
  const okLabel = usePrompt((s) => s.confirmOk);
  const cancelLabel = usePrompt((s) => s.confirmCancel);
  const resolve = usePrompt((s) => s.resolveConfirm);
  const okRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (message) {
      const id = requestAnimationFrame(() => okRef.current?.focus());
      return () => cancelAnimationFrame(id);
    }
  }, [message]);

  if (!message) return null;

  return (
    <div
      className="prompt-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) resolve(false); // scrim = cancel
      }}
    >
      <div
        className="prompt-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label={message}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            resolve(true);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            resolve(false);
          }
        }}
      >
        <div className="prompt-label">{message}</div>
        <div className="prompt-actions">
          <button
            className="tool-button"
            onClick={() => resolve(false)}
            autoFocus
          >
            {cancelLabel}
          </button>
          <button
            ref={okRef}
            className="tool-button primary"
            onClick={() => resolve(true)}
          >
            {okLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
