import { IconMagnifier } from "./icons";
import { openFileDialog } from "../lib/actions";

export function EmptyState() {
  return (
    <div className="empty-state">
      <IconMagnifier />
      <div className="empty-title">No drawing open</div>
      <div className="empty-sub">
        Double-click a <code>.excalidraw</code> file in Finder, drop one here,
        or open a file from the toolbar.
      </div>
      <div className="empty-actions">
        <button className="tool-button primary" onClick={() => void openFileDialog()}>
          Open File…
        </button>
      </div>
      <div className="empty-disclaimer">
        Loupe is an unofficial viewer — not affiliated with Excalidraw.
      </div>
    </div>
  );
}
