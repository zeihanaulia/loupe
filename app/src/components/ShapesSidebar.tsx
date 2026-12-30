import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent } from "react";
import { importSvgAsset, insertGeneralShape } from "../lib/actions";
import { generalShapes } from "../lib/generalShapes";
import { offlineLibraries, offlineSymbols, searchOfflineSymbols, technologyManifest } from "../lib/offlineSymbols";
import { paneRegistry, subscribePanes } from "../lib/paneRegistry";
import { useDocuments } from "../store/documents";
import { editableTabForDoc, useWorkspace } from "../store/workspace";
import { lucideSample, useOptionalPacks } from "../store/optionalPacks";
import { lucideCollection, useLucideCollection } from "../store/lucideCollection";
import { deviconCollection, deviconOperations, useDeviconCollection, useDeviconOperations } from "../store/deviconCollection";

const LIBRARY_KEY = "loupe.shapeLibraries";

function readLibraries(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(LIBRARY_KEY) ?? "null");
    if (Array.isArray(stored) && stored.every((id) => typeof id === "string")) {
      return stored.filter((id) => id === lucideSample.id || id === lucideCollection.id || id === deviconCollection.id || id === deviconOperations.id || offlineLibraries.some((library) => library.id === id));
    }
  } catch { /* Use defaults when storage is unavailable or malformed. */ }
  return offlineLibraries.map((library) => library.id);
}

export function ShapesSidebar({ onClose }: { onClose: () => void }) {
  const [search, setSearch] = useState("");
  const [librarySearch, setLibrarySearch] = useState("");
  const drag = useRef<{ pointerId: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [view, setView] = useState<"shapes" | "libraries">("shapes");
  const [enabled, setEnabled] = useState(readLibraries);
  const { svg: installedSvg, installing, error, load, install } = useOptionalPacks();
  const collection = useLucideCollection();
  const devicon = useDeviconCollection();
  const operations = useDeviconOperations();
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { void collection.load(); }, [collection.load]);
  useEffect(() => { void devicon.load(); }, [devicon.load]);
  useEffect(() => { void operations.load(); }, [operations.load]);
  const activeTabId = useWorkspace((s) => s.groups.find((g) => g.id === s.activeGroupId)?.activeTabId);
  const docId = useWorkspace((s) => activeTabId ? s.tabs[activeTabId]?.docId : undefined);
  const editable = useWorkspace((s) => !!docId && !!activeTabId && editableTabForDoc(s.tabs, docId) === activeTabId);
  const format = useDocuments((s) => docId ? s.docs[docId]?.formatId : undefined);
  const ready = useSyncExternalStore(subscribePanes, () => !!activeTabId && paneRegistry.has(`view_${activeTabId}`), () => false);
  const canInsert = editable && ready && format === "excalidraw";
  const symbols = searchOfflineSymbols(search);
  const groups: { id: string; name: string; symbols: Array<{ id: string; name: string; svg: string }> }[] = offlineLibraries.filter((library) => enabled.includes(library.id)).map((library) => ({
    ...library,
    symbols: symbols.filter((symbol) => (library.symbolIds as readonly string[]).includes(symbol.id)),
  }));
  groups.unshift({ id: "general", name: "General", symbols: generalShapes.filter((shape) => shape.name.toLowerCase().includes(search.trim().toLowerCase())) });
  if (installedSvg && enabled.includes(lucideSample.id)) {
    const matches = "boxes lucide".includes(search.trim().toLowerCase());
    groups.push({ id: lucideSample.id, name: lucideSample.name, symbols: matches ? [{ id: lucideSample.symbolId, name: "Boxes", svg: installedSvg }] : [] });
  }
  if (collection.symbols.length && enabled.includes(lucideCollection.id)) {
    const query = search.trim().toLowerCase();
    groups.push({ id: lucideCollection.id, name: lucideCollection.name,
      symbols: collection.symbols.filter((item) => item.name.toLowerCase().includes(query)) });
  }
  if (devicon.symbols.length && enabled.includes(deviconCollection.id)) {
    const query = search.trim().toLowerCase();
    groups.push({ id: deviconCollection.id, name: deviconCollection.name,
      symbols: devicon.symbols.filter((item) => item.name.toLowerCase().includes(query)) });
  }
  if (operations.symbols.length && enabled.includes(deviconOperations.id)) {
    const query = search.trim().toLowerCase();
    groups.push({ id: deviconOperations.id, name: deviconOperations.name,
      symbols: operations.symbols.filter((item) => item.name.toLowerCase().includes(query)) });
  }
  const hasResults = groups.some((group) => group.symbols.length > 0);
  const libraryQuery = librarySearch.trim().toLowerCase();
  const matchesLibrary = (name: string) => name.toLowerCase().includes(libraryQuery);
  const hasLibraryResults = [...offlineLibraries.map((library) => library.name),
    "Lucide sample", "Lucide infrastructure", "Devicon technology", "Devicon operations"].some(matchesLibrary);

  function setLibrary(id: string, checked: boolean) {
    setEnabled((previous) => {
      const next = checked ? [...previous.filter((item) => item !== id), id] : previous.filter((item) => item !== id);
      try { localStorage.setItem(LIBRARY_KEY, JSON.stringify(next)); } catch { /* Continue for this session. */ }
      return next;
    });
  }

  function insertSymbol(symbol: { id: string; svg: string }, drop?: { tabId: string; clientX: number; clientY: number }) {
    const shape = generalShapes.find((item) => item.id === symbol.id);
    if (shape) insertGeneralShape(shape.type, drop);
    else void importSvgAsset(symbol.svg, drop);
  }

  function endShapeDrag(event: PointerEvent<HTMLButtonElement>, symbol: { id: string; svg: string }) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    if (!current.moved) return;
    suppressClick.current = true;
    setTimeout(() => { suppressClick.current = false; }, 0);
    const pane = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>(".pane.active");
    if (!pane?.dataset.tab || pane.dataset.readonly !== "false") return;
    insertSymbol(symbol, { tabId: pane.dataset.tab, clientX: event.clientX, clientY: event.clientY });
  }

  return (
    <aside className="shapes-sidebar" aria-label="Shapes">
      <div className="shapes-header">
        {view === "libraries" && <button className="tool-button" aria-label="Back to Shapes" onClick={() => setView("shapes")}>←</button>}
        <h2>{view === "shapes" ? "Shapes" : "Libraries"}</h2>
        <button className="tool-button" aria-label="Close Shapes" onClick={onClose}>×</button>
      </div>
      <div className="shapes-content">
        {view === "libraries" ? (
          <>
            <label className="shapes-search">
              <span>Search libraries</span>
              <input type="search" value={librarySearch} onChange={(event) => setLibrarySearch(event.target.value)} placeholder="Search libraries" />
            </label>
            <p className="shapes-empty">Bundled libraries · Available offline</p>
            {offlineLibraries.filter((library) => matchesLibrary(library.name)).map((library) => (
              <label className="library-row" key={library.id}>
                <span className="library-preview" aria-hidden="true">
                  {library.symbolIds.slice(0, 2).map((id) => {
                    const symbol = offlineSymbols.find((item) => item.id === id);
                    return symbol && <img key={id} src={`data:image/svg+xml,${encodeURIComponent(symbol.svg)}`} alt="" />;
                  })}
                </span>
                <span>{library.name}{library.id === "technology" && (
                  <small className="library-meta">Loupe original · MIT · {technologyManifest.reduce((sum, asset) => sum + asset.bytes, 0)} bytes</small>
                )}</span>
                <input type="checkbox" checked={enabled.includes(library.id)}
                  onChange={(event) => setLibrary(library.id, event.target.checked)} />
              </label>
            ))}
            <div className="library-row" hidden={!matchesLibrary("Lucide sample")}>
              <span>Lucide sample
                <small className="library-meta">Lucide 0.468.0 · ISC · 824 bytes</small>
                <details className="library-provenance">
                  <summary>Provenance</summary>
                  <small className="library-meta">{lucideSample.source}</small>
                  <small className="library-meta">SHA-256: {lucideSample.sha256}</small>
                </details>
              </span>
              {installedSvg ? (
                <label><input aria-label="Lucide sample" type="checkbox" checked={enabled.includes(lucideSample.id)}
                  onChange={(event) => setLibrary(lucideSample.id, event.target.checked)} /> Enabled</label>
              ) : (
                <button className="tool-button" disabled={installing} aria-label="Install Lucide sample"
                  onClick={() => void install().then((ok) => { if (ok) setLibrary(lucideSample.id, true); })}>
                  {installing ? "Installing…" : "Install"}
                </button>
              )}
            </div>
            {error && <p className="shapes-empty" role="alert">{error}</p>}
            <div className="library-row" hidden={!matchesLibrary("Lucide infrastructure")}>
              <span>Lucide infrastructure
                <small className="library-meta">Lucide 0.468.0 · ISC · 3,558 bytes · 8 icons</small>
                <details className="library-provenance">
                  <summary>Provenance</summary>
                  <small className="library-meta">{lucideCollection.source}</small>
                </details>
                <details><summary>Asset checksums</summary>
                  {lucideCollection.assets.map((asset) => (
                    <small className="library-meta" key={asset.id}>{asset.id}.svg · {asset.bytes} bytes · SHA-256: {asset.sha256}</small>
                  ))}
                </details>
              </span>
              {collection.symbols.length ? (
                <label><input aria-label="Lucide infrastructure" type="checkbox" checked={enabled.includes(lucideCollection.id)}
                  onChange={(event) => setLibrary(lucideCollection.id, event.target.checked)} /> Enabled</label>
              ) : (
                <button className="tool-button" disabled={collection.installing} aria-label="Install Lucide infrastructure"
                  onClick={() => void collection.install().then((ok) => { if (ok) setLibrary(lucideCollection.id, true); })}>
                  {collection.installing ? "Installing…" : "Install"}
                </button>
              )}
            </div>
            {collection.error && <p className="shapes-empty" role="alert">{collection.error}</p>}
            <div className="library-row" hidden={!matchesLibrary("Devicon technology")}>
              <span>Devicon technology
                <small className="library-meta">Devicon v2.18.0 · MIT · 26,687 bytes · 5 icons</small>
                <small className="library-meta">Trademarks belong to their owners; identify products only, without implying endorsement. Follow each brand policy.</small>
                <details className="library-provenance">
                  <summary>Provenance</summary>
                  <small className="library-meta">Devicon · Copyright © 2015 konpa · MIT notice included</small>
                  <small className="library-meta">{deviconCollection.source}</small>
                </details>
                <details><summary>Asset checksums</summary>
                  {deviconCollection.assets.map((asset) => (
                    <small className="library-meta" key={asset.id}>{asset.id} · {asset.bytes} bytes · SHA-256: {asset.sha256}</small>
                  ))}
                </details>
              </span>
              {devicon.symbols.length ? (
                <label><input aria-label="Devicon technology" type="checkbox" checked={enabled.includes(deviconCollection.id)}
                  onChange={(event) => setLibrary(deviconCollection.id, event.target.checked)} /> Enabled</label>
              ) : (
                <button className="tool-button" disabled={devicon.installing} aria-label="Install Devicon technology"
                  onClick={() => void devicon.install().then((ok) => { if (ok) setLibrary(deviconCollection.id, true); })}>
                  {devicon.installing ? "Installing…" : "Install"}
                </button>
              )}
            </div>
            {devicon.error && <p className="shapes-empty" role="alert">{devicon.error}</p>}
            <div className="library-row" hidden={!matchesLibrary("Devicon operations")}>
              <span>Devicon operations
                <small className="library-meta">Devicon v2.18.0 · MIT · 10,724 bytes · 6 icons</small>
                <small className="library-meta">Trademarks belong to their owners; identify products only, without implying endorsement. Follow each brand policy.</small>
                <details className="library-provenance">
                  <summary>Provenance</summary>
                  <small className="library-meta">Devicon · Copyright © 2015 konpa · MIT notice included</small>
                  <small className="library-meta">{deviconOperations.source}</small>
                </details>
                <details><summary>Asset checksums</summary>
                  {deviconOperations.assets.map((asset) => (
                    <small className="library-meta" key={asset.id}>{asset.id} · {asset.bytes} bytes · SHA-256: {asset.sha256}</small>
                  ))}
                </details>
              </span>
              {operations.symbols.length ? (
                <label><input aria-label="Devicon operations" type="checkbox" checked={enabled.includes(deviconOperations.id)}
                  onChange={(event) => setLibrary(deviconOperations.id, event.target.checked)} /> Enabled</label>
              ) : (
                <button className="tool-button" disabled={operations.installing} aria-label="Install Devicon operations"
                  onClick={() => void operations.install().then((ok) => { if (ok) setLibrary(deviconOperations.id, true); })}>
                  {operations.installing ? "Installing…" : "Install"}
                </button>
              )}
            </div>
            {operations.error && <p className="shapes-empty" role="alert">{operations.error}</p>}
            {!hasLibraryResults && <p className="shapes-empty">No matching libraries.</p>}
          </>
        ) : (
          <>
        <label className="shapes-search">
          <span>Search shapes</span>
          <input id="shapes-search-input" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search shapes" />
        </label>
        {groups.filter((group) => group.symbols.length > 0).map((group) => (
        <details key={group.id} open>
          <summary>{group.name}</summary>
            <div className="shapes-grid">
              {group.symbols.map((symbol) => (
                <button key={symbol.id} className={`shape-item${symbol.id.startsWith("devicon-") ? " shape-item-color" : ""}`} title={symbol.name}
                  aria-label={`Insert ${symbol.name}`} disabled={!canInsert}
                  draggable={false}
                  onPointerDown={(event) => {
                    if (!canInsert || event.button !== 0) return;
                    drag.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
                    event.currentTarget.setPointerCapture(event.pointerId);
                  }}
                  onPointerMove={(event) => {
                    const current = drag.current;
                    if (current?.pointerId === event.pointerId && Math.hypot(event.clientX - current.x, event.clientY - current.y) >= 6) {
                      current.moved = true;
                    }
                  }}
                  onPointerUp={(event) => endShapeDrag(event, symbol)}
                  onPointerCancel={() => { drag.current = null; }}
                  onClick={() => {
                    if (!suppressClick.current) insertSymbol(symbol);
                  }}>
                  <img src={`data:image/svg+xml,${encodeURIComponent(symbol.svg)}`} alt="" draggable={false} />
                  <span>{symbol.name}</span>
                </button>
              ))}
            </div>
        </details>
        ))}
        {!hasResults && <p className="shapes-empty">{enabled.length ? "No matching shapes." : "No libraries enabled. Use More shapes to enable one."}</p>}
        {!canInsert && <p className="shapes-empty">Select an editable Excalidraw document to insert shapes.</p>}
          </>
        )}
      </div>
      <div className="shapes-footer">
        {view === "shapes" && <>
          <button className="tool-button" disabled={!canInsert} onClick={() => void importSvgAsset()}>Import SVG</button>
          <button className="tool-button" onClick={() => setView("libraries")}>More shapes</button>
        </>}
      </div>
    </aside>
  );
}
