import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDocuments } from "./documents";
import { editableTabForDoc, useWorkspace } from "./workspace";
import { platform } from "../lib/platform";
import { usePrompt } from "./promptStore";
import { loadScene } from "../lib/excalidrawIO";
import { sampleJson } from "../test/fixtures";
import { splitActive } from "../lib/actions";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** All confirmations now go through the in-app prompt modal. */
const spyConfirm = () =>
  vi.spyOn(usePrompt.getState(), "askConfirm").mockResolvedValue(false);
/** commit debounce (200ms) + draft debounce (500ms) + margin */
const SETTLED = 900;

const seed = (path: string, json = sampleJson()) =>
  (platform.__seed as (p: string, c: string) => void)(path, json);

const readFs = (path: string): string | undefined => {
  const all = JSON.parse(localStorage.getItem("loupe.fs") ?? "{}");
  return all[path];
};

beforeEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  useWorkspace.setState({
    tabs: {},
    groups: [{ id: "group_1", tabIds: [], activeTabId: null }],
    activeGroupId: "group_1",
    orientation: "horizontal",
    sizes: [100],
    hydrated: false,
  });
  useDocuments.setState({ docs: {}, order: [], error: null });
});

describe("documents — opening files (acceptance: double-click opens)", () => {
  it("opens a file into a new document + tab", async () => {
    seed("/docs/a.excalidraw");
    const res = await useDocuments.getState().openPath("/docs/a.excalidraw");
    expect(res.error).toBeUndefined();
    expect(res.alreadyOpen).toBe(false);
    const doc = useDocuments.getState().docs[res.docId];
    expect(doc.name).toBe("a.excalidraw");
    expect(doc.dirty).toBe(false);
    expect(doc.elements).toHaveLength(1);
    // tab created
    expect(Object.keys(useWorkspace.getState().tabs)).toHaveLength(1);
  });

  it("opening the same file again focuses the existing tab (no duplicate)", async () => {
    seed("/docs/a.excalidraw");
    const first = await useDocuments.getState().openPath("/docs/a.excalidraw");
    const second = await useDocuments.getState().openPath("/docs/a.excalidraw");
    expect(second.alreadyOpen).toBe(true);
    expect(second.docId).toBe(first.docId);
    expect(Object.keys(useDocuments.getState().docs)).toHaveLength(1);
    expect(Object.keys(useWorkspace.getState().tabs)).toHaveLength(1);
  });

  it("supports opening multiple files simultaneously", async () => {
    seed("/docs/a.excalidraw");
    seed("/docs/b.excalidraw", sampleJson({ rectId: "rect_b", rectX: 99 }));
    await useDocuments.getState().openPath("/docs/a.excalidraw");
    await useDocuments.getState().openPath("/docs/b.excalidraw");
    expect(Object.keys(useDocuments.getState().docs)).toHaveLength(2);
    expect(Object.keys(useWorkspace.getState().tabs)).toHaveLength(2);
  });

  it("surfaces an error instead of crashing on a broken file", async () => {
    seed("/docs/broken.excalidraw", "{broken");
    const res = await useDocuments.getState().openPath("/docs/broken.excalidraw");
    expect(res.error).toBeTruthy();
    expect(useDocuments.getState().error).toContain("broken.excalidraw");
    expect(Object.keys(useDocuments.getState().docs)).toHaveLength(0);
  });

  it("concurrent opens of the same path share one load (race guard)", async () => {
    seed("/docs/a.excalidraw");
    const [r1, r2] = await Promise.all([
      useDocuments.getState().openPath("/docs/a.excalidraw"),
      useDocuments.getState().openPath("/docs/a.excalidraw"),
    ]);
    expect(r1.docId).toBe(r2.docId);
    expect(Object.keys(useDocuments.getState().docs)).toHaveLength(1);
    expect(Object.keys(useWorkspace.getState().tabs)).toHaveLength(1);
  });

  it("registers the file in recent files", async () => {
    seed("/docs/a.excalidraw");
    await useDocuments.getState().openPath("/docs/a.excalidraw");
    await sleep(10);
    expect(await platform.recentFiles()).toContain("/docs/a.excalidraw");
  });
});

/** Real callers always use their registered editable tab; tests must too. */
const editableViewId = (docId: string) =>
  `view_${editableTabForDoc(useWorkspace.getState().tabs, docId)}`;

describe("documents — editing & saving (acceptance: save, integrity)", () => {
  it("marks the document dirty after a change and clean after save", async () => {
    seed("/docs/a.excalidraw");
    const { docId } = await useDocuments.getState().openPath("/docs/a.excalidraw");

    // simulate an edit through the real onChange pipeline
    const doc = useDocuments.getState().docs[docId];
    const edited = JSON.parse(sampleJson());
    edited.elements[0].x = 555;
    const scene = loadScene(JSON.stringify(edited));
    useDocuments.getState().applyChange(docId, {
      viewId: editableViewId(docId),
      elements: scene.elements,
      appState: scene.appState,
      files: scene.files,
    });
    await sleep(300);
    expect(useDocuments.getState().docs[docId].dirty).toBe(true);

    const saved = await useDocuments.getState().save(docId);
    expect(saved).toBe(true);
    const after = useDocuments.getState().docs[docId];
    expect(after.dirty).toBe(false);

    const onDisk = readFs("/docs/a.excalidraw")!;
    expect(onDisk).toContain("555");
    // saved content reloads to the same scene (integrity)
    expect(loadScene(onDisk).json).toBe(after.json);
    expect(doc.elements).toHaveLength(1);
  });

  it("keeps two documents independently dirty", async () => {
    seed("/docs/a.excalidraw");
    seed("/docs/b.excalidraw", sampleJson({ rectId: "rect_b" }));
    const a = await useDocuments.getState().openPath("/docs/a.excalidraw");
    const b = await useDocuments.getState().openPath("/docs/b.excalidraw");

    const sceneA = loadScene(sampleJson({ rectX: 777 }));
    useDocuments.getState().applyChange(a.docId, {
      viewId: editableViewId(a.docId),
      elements: sceneA.elements,
      appState: sceneA.appState,
      files: sceneA.files,
    });
    await sleep(300);

    expect(useDocuments.getState().docs[a.docId].dirty).toBe(true);
    expect(useDocuments.getState().docs[b.docId].dirty).toBe(false);
    expect(useDocuments.getState().docs[b.docId].elements).toHaveLength(1);
    expect(b.docId).not.toBe(a.docId);
  });

  it("reordered appState keys do NOT mark a clean document dirty", async () => {
    seed("/docs/a.excalidraw");
    const { docId } = await useDocuments.getState().openPath("/docs/a.excalidraw");
    const doc = useDocuments.getState().docs[docId];
    expect(doc.dirty).toBe(false);

    // same VALUES, different key order than restore()'s output (the exact
    // regression that made freshly opened docs flip to "Unsaved changes")
    useDocuments.getState().applyChange(docId, {
      viewId: editableViewId(docId),
      elements: doc.elements,
      appState: {
        viewBackgroundColor: doc.appState.viewBackgroundColor!,
        // runtime value can be null (grid off) even though AppState types it
        // as number — forward it verbatim, only the KEY ORDER may differ
        gridSize: doc.appState.gridSize as number,
        gridStep: doc.appState.gridStep!,
        gridModeEnabled: doc.appState.gridModeEnabled!,
      },
      files: doc.files,
    });
    await sleep(300);
    expect(useDocuments.getState().docs[docId].dirty).toBe(false);
  });

  it("view-state-only changes do not mark the document dirty", async () => {
    seed("/docs/a.excalidraw");
    const { docId } = await useDocuments.getState().openPath("/docs/a.excalidraw");
    const doc = useDocuments.getState().docs[docId];
    // same elements, different (non-persisted) appState — like a zoom change
    useDocuments.getState().applyChange(docId, {
      viewId: editableViewId(docId),
      elements: doc.elements,
      appState: { ...doc.appState, zoom: 2 as never },
      files: doc.files,
    });
    await sleep(300);
    expect(useDocuments.getState().docs[docId].dirty).toBe(false);
  });
});

describe("documents — external modification (never overwrite silently)", () => {
  it("detects an external change and asks before overwriting", async () => {
    seed("/docs/a.excalidraw");
    const { docId } = await useDocuments.getState().openPath("/docs/a.excalidraw");

    // another program touches the file
    (platform.__touch as (p: string) => void)("/docs/a.excalidraw");

    const changed = await useDocuments.getState().checkExternal(docId);
    expect(changed).toBe(true);
    expect(useDocuments.getState().docs[docId].externalModified).toBe(true);

    const confirmSpy = spyConfirm(); // user cancels
    const saved = await useDocuments.getState().save(docId);
    expect(saved).toBe(false);
    expect(confirmSpy).toHaveBeenCalled();
    // file on disk untouched by us
    expect(readFs("/docs/a.excalidraw")).toBe(sampleJson());
  });

  it("overwrites only after explicit confirmation", async () => {
    seed("/docs/a.excalidraw");
    const { docId } = await useDocuments.getState().openPath("/docs/a.excalidraw");
    (platform.__touch as (p: string) => void)("/docs/a.excalidraw");
    spyConfirm().mockResolvedValue(true); // user confirms

    const saved = await useDocuments.getState().save(docId);
    expect(saved).toBe(true);
    expect(useDocuments.getState().docs[docId].externalModified).toBe(false);
    expect(useDocuments.getState().docs[docId].dirty).toBe(false);
  });

  it("reloadFromDisk picks up external content", async () => {
    seed("/docs/a.excalidraw");
    const { docId } = await useDocuments.getState().openPath("/docs/a.excalidraw");
    const external = sampleJson({ rectX: 12345 });
    (platform.__seed as (p: string, c: string) => void)(
      "/docs/a.excalidraw",
      external,
    );
    (platform.__touch as (p: string) => void)("/docs/a.excalidraw");
    await useDocuments.getState().reloadFromDisk(docId);
    const doc = useDocuments.getState().docs[docId];
    expect(doc.elements[0].x).toBe(12345);
    expect(doc.dirty).toBe(false);
    expect(doc.externalModified).toBe(false);
  });
});

describe("documents — unsaved-change confirmation & drafts", () => {
  it("closing a dirty document asks first; 'Don't Save' discards", async () => {
    seed("/docs/a.excalidraw");
    const { docId } = await useDocuments.getState().openPath("/docs/a.excalidraw");
    const scene = loadScene(sampleJson({ rectX: 42 }));
    useDocuments.getState().applyChange(docId, {
      viewId: editableViewId(docId),
      elements: scene.elements,
      appState: scene.appState,
      files: scene.files,
    });
    await sleep(300);

    const confirmSpy = spyConfirm(); // "Don't Save"
    await useDocuments.getState().closeDoc(docId);
    expect(confirmSpy).toHaveBeenCalled();
    expect(useDocuments.getState().docs[docId]).toBeUndefined();
    // file unchanged
    expect(readFs("/docs/a.excalidraw")).toBe(sampleJson());
  });

  it("closing a dirty document saves when the user picks Save", async () => {
    seed("/docs/a.excalidraw");
    const { docId } = await useDocuments.getState().openPath("/docs/a.excalidraw");
    const scene = loadScene(sampleJson({ rectX: 42 }));
    useDocuments.getState().applyChange(docId, {
      viewId: editableViewId(docId),
      elements: scene.elements,
      appState: scene.appState,
      files: scene.files,
    });
    await sleep(300);
    spyConfirm().mockResolvedValue(true); // "Save"
    await useDocuments.getState().closeDoc(docId);
    expect(useDocuments.getState().docs[docId]).toBeUndefined();
    expect(readFs("/docs/a.excalidraw")).toContain("42");
  });

  it("aborts closing when the save is cancelled", async () => {
    seed("/docs/a.excalidraw");
    const { docId } = await useDocuments.getState().openPath("/docs/a.excalidraw");
    const scene = loadScene(sampleJson({ rectX: 9 }));
    useDocuments.getState().applyChange(docId, {
      viewId: editableViewId(docId),
      elements: scene.elements,
      appState: scene.appState,
      files: scene.files,
    });
    await sleep(300);
    spyConfirm().mockResolvedValue(true); // "Save" on close prompt
    vi.spyOn(platform, "saveTextAtomic").mockRejectedValue("cancelled");
    await useDocuments.getState().closeDoc(docId);
    // document must survive — the save itself was cancelled
    expect(useDocuments.getState().docs[docId]).toBeDefined();
  });

  it("writes a crash-recovery draft while dirty and removes it on save", async () => {
    seed("/docs/a.excalidraw");
    const { docId } = await useDocuments.getState().openPath("/docs/a.excalidraw");
    const scene = loadScene(sampleJson({ rectX: 31337 }));
    useDocuments.getState().applyChange(docId, {
      viewId: editableViewId(docId),
      elements: scene.elements,
      appState: scene.appState,
      files: scene.files,
    });
    await sleep(SETTLED); // commit (200ms) + draft (500ms)
    const draft = await platform.draftLoad("/docs/a.excalidraw");
    expect(draft).toBeTruthy();
    expect(draft).toContain("31337");

    await useDocuments.getState().save(docId);
    await sleep(50);
    expect(await platform.draftLoad("/docs/a.excalidraw")).toBeNull();
  });

  it("restores a newer draft on open (crash recovery)", async () => {
    seed("/docs/a.excalidraw");
    // crash happened after an edit but before save: draft exists with newer content
    const draftScene = loadScene(sampleJson({ rectX: 77777 }));
    await platform.draftSave("/docs/a.excalidraw", draftScene.json);

    const { docId } = await useDocuments.getState().openPath("/docs/a.excalidraw");
    const doc = useDocuments.getState().docs[docId];
    expect(doc.elements[0].x).toBe(77777);
    expect(doc.dirty).toBe(true); // draft differs from disk → must re-save
  });
});

describe("documents — Mermaid source lifecycle (acceptance: native .mmd round-trip)", () => {
  const mmdPath = "/docs/flow.mmd";
  const source = "graph TD\n  A[Client] --> B[Gateway]\n";

  it("opens, edits, saves and reopens native Mermaid source", async () => {
    seed(mmdPath, source);
    const { docId } = await useDocuments.getState().openPath(mmdPath);
    const doc = useDocuments.getState().docs[docId];
    expect(doc.formatId).toBe("mermaid");
    expect(doc.json).toBe(source);
    expect(doc.dirty).toBe(false);

    const tabId = Object.keys(useWorkspace.getState().tabs)[0];
    const edited = `${source}  C[API] --> B\n`;
    expect(useDocuments.getState().applyText(docId, edited, `view_${tabId}`)).toBe(true);
    useDocuments.getState().flush(docId);
    expect(useDocuments.getState().docs[docId].dirty).toBe(true);
    expect(await useDocuments.getState().save(docId)).toBe(true);
    expect(readFs(mmdPath)).toBe(edited);

    await useDocuments.getState().closeDoc(docId);
    const reopened = await useDocuments.getState().openPath(mmdPath);
    expect(useDocuments.getState().docs[reopened.docId].json).toBe(edited);
    expect(useDocuments.getState().docs[reopened.docId].dirty).toBe(false);
  });

  it("rejects an edit from a read-only secondary view", async () => {
    seed(mmdPath, source);
    const { docId } = await useDocuments.getState().openPath(mmdPath);
    const primary = Object.keys(useWorkspace.getState().tabs)[0];
    useWorkspace.getState().split("horizontal");
    const secondary = Object.values(useWorkspace.getState().tabs).find((t) => t.id !== primary)!.id;
    expect(useDocuments.getState().applyText(docId, "graph LR\n", `view_${secondary}`)).toBe(false);
    useDocuments.getState().flush(docId);
    expect(useDocuments.getState().docs[docId].json).toBe(source);
    expect(useDocuments.getState().applyText(docId, "graph LR\n", `view_${primary}`)).toBe(true);
    useDocuments.getState().flush(docId);
    expect(useDocuments.getState().docs[docId].json).toBe("graph LR\n");
  });

  it("flushes in-flight edits before splitting so the new view cannot clobber them", async () => {
    seed(mmdPath, source);
    const { docId } = await useDocuments.getState().openPath(mmdPath);
    const primary = Object.keys(useWorkspace.getState().tabs)[0];
    const edited = `${source}  C[API] --> B\n`;
    expect(useDocuments.getState().applyText(docId, edited, `view_${primary}`)).toBe(true);
    // Deliberately NO manual flush: the split action must commit the pending
    // edit itself. The second view mounts from committed store state, so an
    // unflushed edit would be overwritten by the mount echo (the reported
    // disappearing-connector race).
    splitActive("horizontal");
    expect(useDocuments.getState().docs[docId].json).toBe(edited);
  });

  it("preserves the source bytes when opening a malformed .mmd is attempted as JSON", async () => {
    const badPath = "/docs/bad.mmd";
    seed(badPath, "\u0000binary\u0000not\u0000text\u0000");
    const original = readFs(badPath)!;
    const res = await useDocuments.getState().openPath(badPath);
    expect(res.error).toBeTruthy();
    expect(readFs(badPath)).toBe(original);
  });
});

describe("documents — workspace restore (acceptance: restart restore)", () => {
  it("opens silently for restore without creating tabs", async () => {
    seed("/docs/a.excalidraw");
    const res = await useDocuments.getState().openPath("/docs/a.excalidraw", {
      silent: true,
    });
    expect(res.docId).toBeTruthy();
    expect(Object.keys(useWorkspace.getState().tabs)).toHaveLength(0);
    // and a later non-silent open reuses the same doc
    const again = await useDocuments.getState().openPath("/docs/a.excalidraw");
    expect(again.docId).toBe(res.docId);
    expect(Object.keys(useDocuments.getState().docs)).toHaveLength(1);
  });
});
