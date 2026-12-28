import { useEffect, useRef } from "react";
import { usePrompt } from "../store/promptStore";

/**
 * Modal text prompt (DESIGN-SYSTEM §6.9): hairline border, radius,
 * shadow.medium, accent focus ring, Enter = OK, Escape = Cancel.
 */
export function PromptDialog() {
  const message = usePrompt((s) => s.message);
  const value = usePrompt((s) => s.value);
  const submit = usePrompt((s) => s.submit);
  const cancel = usePrompt((s) => s.cancel);
  const setValue = usePrompt((s) => s.setValue);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (message) {
      const id = requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [message]);

  if (!message) return null;

  return (
    <div
      className="prompt-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) cancel();
      }}
    >
      <div
        className="prompt-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={message}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
        }}
      >
        <label className="prompt-label" htmlFor="loupe-prompt-input">
          {message}
        </label>
        <input
          id="loupe-prompt-input"
          ref={inputRef}
          className="prompt-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
        <div className="prompt-actions">
          <button className="tool-button" onClick={cancel}>
            Cancel
          </button>
          <button className="tool-button primary" onClick={submit}>
            OK
          </button>
        </div>
      </div>
    </div>
  );
}
