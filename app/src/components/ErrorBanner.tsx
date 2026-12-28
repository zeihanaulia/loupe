import { useDocuments } from "../store/documents";

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="error-banner" role="alert">
      <span className="error-text">{message}</span>
      <button onClick={() => useDocuments.getState().clearError()}>
        Dismiss
      </button>
    </div>
  );
}
