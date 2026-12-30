import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDocuments } from "./documents";
import { editableTabForDoc, useWorkspace } from "./workspace";
import { platform, tauriPlatform } from "../lib/platform";
import { loadScene } from "../lib/excalidrawIO";
import { sampleJson } from "../test/fixtures";
import { usePrompt } from "./promptStore";
import { renameActiveDoc } from "../lib/actions";

const path = "/phase0/fixture.excalidraw";
const readFixture = () =>
  (JSON.parse(localStorage.getItem("loupe.fs") ?? "{}") as Record<string, string>)[path];

/** Real callers always use their registered editable tab; tests must too. */
const editableViewId = (docId: string) =>
  `view_${editableTabForDoc(useWorkspace.getState().tabs, docId)}`;

beforeEach(() => {
  localStorage.clear();
  useDocuments.setState({ docs: {}, order: [], error: null });
  useWorkspace.setState({
    tabs: {},
    groups: [{ id: "group_1", tabIds: [], activeTabId: null }],
    activeGroupId: "group_1",
    orientation: "horizontal",
    sizes: [100],
    hydrated: false,
  });
});

describe("Phase 0 document integrity in the browser fake filesystem", () => {
  it("uses collision-resistant native draft keys instead of legacy aliases", () => {
    // Identity requires the full-key hash, not just the flattened name: the
    // legacy aliases that used to share one draft file are now distinct.
    expect(tauriPlatform.sameDraftKey("/docs/😀.mmd", "/docs/_.mmd")).toBe(false);
    expect(tauriPlatform.sameDraftKey("/docs/😀.mmd", "/docs/__.mmd")).toBe(false);
    expect(tauriPlatform.sameDraftKey("/docs/😀.mmd", "/docs/😀.mmd")).toBe(true);
    expect(tauriPlatform.sameDraftKey("/docs/a b.mmd", "/docs/a_b.mmd")).toBe(false);
  });

  it("preserves edits made while rename is in flight", async () => {
    const source = "/phase0/flow.mmd";
    const destination = "/phase0/renamed.mmd";
    platform.__seed!(source, "graph TD\nA --> B\n");
    const { docId } = await useDocuments.getState().openPath(source);
    const originalRename = platform.rename.bind(platform);
    let resume!: () => void;
    const blocked = new Promise<void>((resolve) => { resume = resolve; });
    const rename = vi.spyOn(platform, "rename").mockImplementation(async (from, to) => {
      await blocked;
      await originalRename(from, to);
    });
    try {
      const operation = renameActiveDoc("renamed");
      await vi.waitFor(() => expect(rename).toHaveBeenCalled());
      expect(useDocuments.getState().applyText(docId, "graph LR\nA --> C\n", editableViewId(docId))).toBe(true);
      useDocuments.getState().flush(docId);
      resume();
      expect(await operation).toBe(true);
      const doc = useDocuments.getState().docs[docId];
      expect(doc.path).toBe(destination);
      expect(doc.json).toBe("graph LR\nA --> C\n");
      expect(doc.dirty).toBe(true);
      expect(await platform.draftLoad(destination)).toBe(doc.json);
    } finally {
      rename.mockRestore();
    }
  });

  it("keeps the new path if recents update fails after the move", async () => {
    const source = "/phase0/flow.mmd";
    platform.__seed!(source, "graph TD\nA --> B\n");
    const { docId } = await useDocuments.getState().openPath(source);
    const recents = vi.spyOn(platform, "removeRecentFile").mockRejectedValue(new Error("store unavailable"));
    try {
      expect(await renameActiveDoc("renamed")).toBe(true);
      expect(useDocuments.getState().docs[docId].path).toBe("/phase0/renamed.mmd");
      expect(await platform.readText("/phase0/renamed.mmd")).toBe("graph TD\nA --> B\n");
      expect(useDocuments.getState().error).toMatch(/recents/i);
    } finally {
      recents.mockRestore();
    }
  });

  it("serializes save and close behind an in-flight rename", async () => {
    const source = "/phase0/flow.mmd";
    const destination = "/phase0/renamed.mmd";
    platform.__seed!(source, "graph TD\nA --> B\n");
    const { docId } = await useDocuments.getState().openPath(source);
    const originalRename = platform.rename.bind(platform);
    let resume!: () => void;
    const blocked = new Promise<void>((resolve) => { resume = resolve; });
    const rename = vi.spyOn(platform, "rename").mockImplementation(async (from, to) => {
      await blocked;
      await originalRename(from, to);
    });
    try {
      const operation = renameActiveDoc("renamed");
      await vi.waitFor(() => expect(rename).toHaveBeenCalled());
      useDocuments.getState().applyText(docId, "graph LR\nA --> C\n", editableViewId(docId));
      const save = useDocuments.getState().save(docId);
      const close = useDocuments.getState().closeDoc(docId);
      expect(useDocuments.getState().docs[docId]).toBeDefined();
      resume();
      expect(await operation).toBe(true);
      expect(await save).toBe(true);
      await close;
      expect(await platform.readText(destination)).toBe("graph LR\nA --> C\n");
      await expect(platform.readText(source)).rejects.toThrow();
      expect(useDocuments.getState().docs[docId]).toBeUndefined();
    } finally {
      rename.mockRestore();
    }
  });

  it("preserves the old recovery draft when the new draft cannot be written", async () => {
    const source = "/phase0/flow.mmd";
    const destination = "/phase0/renamed.mmd";
    platform.__seed!(source, "graph TD\nA --> B\n");
    const { docId } = await useDocuments.getState().openPath(source);
    const edited = "graph LR\nA --> C\n";
    useDocuments.getState().applyText(docId, edited, editableViewId(docId));
    useDocuments.getState().flush(docId);
    await platform.draftSave(source, edited);
    const originalDraftSave = platform.draftSave.bind(platform);
    const saveDraft = vi.spyOn(platform, "draftSave").mockImplementation(async (key, text) => {
      if (key === destination) throw new Error("disk unavailable");
      await originalDraftSave(key, text);
    });
    try {
      expect(await renameActiveDoc("renamed")).toBe(true);
      expect(await platform.draftLoad(source)).toBe(edited);
      expect(useDocuments.getState().docs[docId].path).toBe(destination);
      expect(useDocuments.getState().docs[docId].json).toBe(edited);
      expect(useDocuments.getState().error).toMatch(/draft/i);
    } finally {
      saveDraft.mockRestore();
    }
  });

  it("waits for an older draft write before removing the old rename key", async () => {
    const source = "/phase0/flow.mmd";
    const destination = "/phase0/renamed.mmd";
    platform.__seed!(source, "graph TD\nA --> B\n");
    const { docId } = await useDocuments.getState().openPath(source);
    const edited = "graph LR\nA --> C\n";
    const originalDraftSave = platform.draftSave.bind(platform);
    let resume!: () => void;
    const blocked = new Promise<void>((resolve) => { resume = resolve; });
    const write = vi.spyOn(platform, "draftSave").mockImplementation(async (key, text) => {
      if (key === source) await blocked;
      await originalDraftSave(key, text);
    });
    try {
      useDocuments.getState().applyText(docId, edited, editableViewId(docId));
      useDocuments.getState().flush(docId);
      await vi.waitFor(() => expect(write).toHaveBeenCalledWith(source, edited), { timeout: 2000 });
      const operation = renameActiveDoc("renamed");
      await vi.waitFor(() => expect(useDocuments.getState().docs[docId].path).toBe(destination));
      resume();
      expect(await operation).toBe(true);
      expect(await platform.draftLoad(destination)).toBe(edited);
      expect(await platform.draftLoad(source)).toBeNull();
    } finally {
      resume();
      write.mockRestore();
    }
  });

  it("does not delete the new recovery draft when native draft keys alias", async () => {
    const source = "/phase0/a b.mmd";
    const destination = "/phase0/a_b.mmd";
    platform.__seed!(source, "graph TD\nA --> B\n");
    const { docId } = await useDocuments.getState().openPath(source);
    const edited = "graph LR\nA --> C\n";
    useDocuments.getState().applyText(docId, edited, editableViewId(docId));
    useDocuments.getState().flush(docId);
    const savedDrafts = new Map<string, string>();
    const key = (value: string) => value.replace(/[^a-zA-Z0-9._-]/gu, "_");
    const save = vi.spyOn(platform, "draftSave").mockImplementation(async (value, text) => { savedDrafts.set(key(value), text); });
    const remove = vi.spyOn(platform, "draftDelete").mockImplementation(async (value) => { savedDrafts.delete(key(value)); });
    const alias = vi.spyOn(platform, "sameDraftKey").mockImplementation((a, b) => key(a) === key(b));
    try {
      expect(await renameActiveDoc("a_b")).toBe(true);
      expect(useDocuments.getState().docs[docId].path).toBe(destination);
      expect(savedDrafts.get(key(destination))).toBe(edited);
    } finally {
      save.mockRestore();
      remove.mockRestore();
      alias.mockRestore();
    }
  });

  it("rejects rename path separators without moving the file", async () => {
    platform.__seed!(path, sampleJson());
    const { docId } = await useDocuments.getState().openPath(path);
    expect(await renameActiveDoc("../outside")).toBe(false);
    expect(useDocuments.getState().docs[docId].path).toBe(path);
    expect(await platform.readText(path)).toBe(sampleJson());
  });

  it("rejects cross-format and unknown Save As destinations without writing", async () => {
    const source = "/phase0/flow.mmd";
    const sourceText = "graph TD\nA --> B\n";
    const target = "/phase0/other.excalidraw";
    const targetText = sampleJson({ rectX: 777 });
    platform.__seed!(source, sourceText);
    platform.__seed!(target, targetText);
    const { docId } = await useDocuments.getState().openPath(source);
    expect(await useDocuments.getState().saveAs(docId, target)).toBe(false);
    expect(await platform.readText(target)).toBe(targetText);
    expect(await useDocuments.getState().saveAs(docId, "/phase0/flow.txt")).toBe(false);
    expect(await platform.fileInfo("/phase0/flow.txt")).toBeNull();
    expect(useDocuments.getState().docs[docId].path).toBe(source);
  });

  it("rejects a same-extension alias resolving to a different document format", async () => {
    const source = "/phase0/flow.mmd";
    const target = "/phase0/other.excalidraw";
    const targetText = sampleJson();
    platform.__seed!(source, "graph TD\nA --> B\n");
    platform.__seed!(target, targetText);
    const { docId } = await useDocuments.getState().openPath(source);
    const canonicalize = vi.spyOn(platform, "canonicalize").mockResolvedValue(target);
    try {
      expect(await useDocuments.getState().saveAs(docId, "/phase0/alias.mmd")).toBe(false);
      expect(await platform.readText(target)).toBe(targetText);
      expect(useDocuments.getState().docs[docId].path).toBe(source);
    } finally {
      canonicalize.mockRestore();
    }
  });

  it("does not write an Excalidraw document over a Mermaid destination", async () => {
    const destination = "/phase0/existing.mmd";
    const original = "graph TD\nA --> B\n";
    platform.__seed!(path, sampleJson());
    platform.__seed!(destination, original);
    const { docId } = await useDocuments.getState().openPath(path);
    expect(await useDocuments.getState().saveAs(docId, destination)).toBe(false);
    expect(await platform.readText(destination)).toBe(original);
    expect(useDocuments.getState().docs[docId].path).toBe(path);
  });

  it("refuses Save As over a different open document", async () => {
    const otherPath = "/phase0/other.excalidraw";
    const originalOther = sampleJson({ rectX: 777 });
    platform.__seed!(path, sampleJson());
    platform.__seed!(otherPath, originalOther);
    const first = await useDocuments.getState().openPath(path);
    const second = await useDocuments.getState().openPath(otherPath);
    expect(first.docId).not.toBe(second.docId);
    expect(await useDocuments.getState().saveAs(first.docId, otherPath)).toBe(false);
    expect(await platform.readText(otherPath)).toBe(originalOther);
    expect(useDocuments.getState().docs[first.docId].path).toBe(path);
    expect(useDocuments.getState().error).toMatch(/already open/i);
  });

  it("recognizes a destination alias of an already open document", async () => {
    const otherPath = "/phase0/other.excalidraw";
    const originalOther = sampleJson({ rectX: 777 });
    platform.__seed!(path, sampleJson());
    platform.__seed!(otherPath, originalOther);
    const first = await useDocuments.getState().openPath(path);
    await useDocuments.getState().openPath(otherPath);
    const canonicalize = vi.spyOn(platform, "canonicalize").mockImplementation(async (value) =>
      value === "/alias.excalidraw" ? otherPath : value,
    );
    try {
      expect(await useDocuments.getState().saveAs(first.docId, "/alias.excalidraw")).toBe(false);
      expect(await platform.readText(otherPath)).toBe(originalOther);
    } finally {
      canonicalize.mockRestore();
    }
  });

  it("routes Save As to the current file through external-change protection", async () => {
    platform.__seed!(path, sampleJson());
    const { docId } = await useDocuments.getState().openPath(path);
    const external = sampleJson({ rectX: 987 });
    platform.__seed!(path, external);
    platform.__touch!(path);
    const saving = useDocuments.getState().saveAs(docId, path);
    await vi.waitFor(() => expect(usePrompt.getState().confirmMessage).not.toBeNull());
    usePrompt.getState().resolveConfirm(false);
    expect(await saving).toBe(false);
    expect(await platform.readText(path)).toBe(external);
  });

  it("open and close without edits leaves the original bytes unchanged", async () => {
    const original = sampleJson();
    platform.__seed!(path, original);
    const { docId } = await useDocuments.getState().openPath(path);
    await useDocuments.getState().closeDoc(docId);
    expect(readFixture()).toBe(original);
  });

  it("rejects malformed input without altering the original bytes", async () => {
    const original = "{invalid";
    platform.__seed!(path, original);
    const result = await useDocuments.getState().openPath(path);
    expect(result.error).toBeTruthy();
    expect(readFixture()).toBe(original);
  });

  it("rejects scene changes from unknown or non-editable view ids (fail closed)", async () => {
    platform.__seed!(path, sampleJson());
    const { docId } = await useDocuments.getState().openPath(path);
    const edited = structuredClone(JSON.parse(sampleJson()));
    edited.elements[0].x = 555;
    const scene = loadScene(JSON.stringify(edited));
    const store = useDocuments.getState();
    const change = { elements: scene.elements, appState: scene.appState, files: scene.files };
    expect(store.applyChange(docId, { viewId: "smoke", ...change })).toBe(false);
    expect(store.applyChange(docId, { viewId: "view_tab_unknown", ...change })).toBe(false);
    expect(useDocuments.getState().docs[docId].dirty).toBe(false);
    useWorkspace.getState().split("horizontal");
    const primary = Object.values(useWorkspace.getState().tabs)[0].id;
    const secondary = Object.values(useWorkspace.getState().tabs).find((tab) => tab.id !== primary)!.id;
    expect(store.applyChange(docId, { viewId: `view_${secondary}`, ...change })).toBe(false);
    expect(store.applyChange(docId, { viewId: `view_${primary}`, ...change })).toBe(true);
  });

  it("rejects edits from a read-only secondary view without losing the primary edit", async () => {
    platform.__seed!(path, sampleJson());
    const { docId } = await useDocuments.getState().openPath(path);
    const primary = Object.values(useWorkspace.getState().tabs)[0].id;
    useWorkspace.getState().split("horizontal");
    const secondary = Object.values(useWorkspace.getState().tabs).find((tab) => tab.id !== primary)!.id;
    const base = JSON.parse(sampleJson());
    const first = structuredClone(base);
    const second = structuredClone(base);
    first.elements[0].x = 111;
    second.elements[0].y = 222;
    const a = loadScene(JSON.stringify(first));
    const b = loadScene(JSON.stringify(second));
    expect(useDocuments.getState().applyChange(docId, { viewId: `view_${primary}`, ...a })).toBe(true);
    expect(useDocuments.getState().applyChange(docId, { viewId: `view_${secondary}`, ...b })).toBe(false);
    useDocuments.getState().flush(docId);
    const element = useDocuments.getState().docs[docId].elements[0];
    expect(element.x).toBe(111);
    expect(element.y).not.toBe(222);
  });

  it("rejects an unsupported future document version without changing the source", async () => {
    const future = { ...JSON.parse(sampleJson()), version: 99999 };
    const original = JSON.stringify(future);
    platform.__seed!(path, original);
    const result = await useDocuments.getState().openPath(path);
    expect(result.error).toBeTruthy();
    expect(readFixture()).toBe(original);
  });

  it.each([undefined, 1, 2])("accepts supported version %s", async (version) => {
    const data = JSON.parse(sampleJson());
    if (version === undefined) delete data.version;
    else data.version = version;
    platform.__seed!(path, JSON.stringify(data));
    const result = await useDocuments.getState().openPath(path);
    expect(result.error).toBeUndefined();
    expect(result.docId).toBeTruthy();
  });

  it.each([0, -1, "2", null, 3])("rejects invalid or unsupported version %s", async (version) => {
    const data = { ...JSON.parse(sampleJson()), version };
    const original = JSON.stringify(data);
    platform.__seed!(path, original);
    const result = await useDocuments.getState().openPath(path);
    expect(result.error).toContain("Unsupported");
    expect(readFixture()).toBe(original);
  });

  it("asks before discarding an unreadable draft: preserved on cancel, opens disk on consent", async () => {
    platform.__seed!(path, sampleJson());
    const draft = JSON.stringify({ ...JSON.parse(sampleJson()), version: 99999 });
    await platform.draftSave(path, draft);
    // Decline: fail closed, draft preserved, file not opened.
    const declining = useDocuments.getState().openPath(path);
    await vi.waitFor(() => expect(usePrompt.getState().confirmMessage).toContain("could not be read"));
    usePrompt.getState().resolveConfirm(false);
    const declined = await declining;
    expect(declined.error).toContain("preserved");
    expect(await platform.draftLoad(path)).toBe(draft);
    expect(Object.keys(useDocuments.getState().docs)).toHaveLength(0);
    // Accept: open the real file from disk, drop the unreadable draft.
    const accepting = useDocuments.getState().openPath(path);
    await vi.waitFor(() => expect(usePrompt.getState().confirmMessage).toContain("could not be read"));
    usePrompt.getState().resolveConfirm(true);
    const accepted = await accepting;
    expect(accepted.error).toBeUndefined();
    const opened = useDocuments.getState().docs[accepted.docId];
    expect(opened.dirty).toBe(false);
    expect(opened.elements[0].x).toBe(10);
    expect(await platform.draftLoad(path)).toBeNull();
  });

  it("removes the superseded draft at the old path after Save As", async () => {
    platform.__seed!(path, sampleJson());
    const { docId } = await useDocuments.getState().openPath(path);
    const store = useDocuments.getState();
    store.applyChange(docId, {
      viewId: editableViewId(docId),
      ...loadScene(sampleJson({ rectX: 42 })),
    });
    store.flush(docId);
    await vi.waitFor(async () => expect(await platform.draftLoad(path)).toBeTruthy());
    expect(await store.saveAs(docId, "/phase0/copy.excalidraw")).toBe(true);
    expect(await platform.draftLoad(path)).toBeNull();
  });

  it("preserves newer edits made while an earlier save is in flight", async () => {
    platform.__seed!(path, sampleJson());
    const { docId } = await useDocuments.getState().openPath(path);
    const first = loadScene(sampleJson({ rectX: 111 }));
    useDocuments.getState().applyChange(docId, { viewId: editableViewId(docId), ...first });
    useDocuments.getState().flush(docId);
    let release!: () => void;
    let started!: () => void;
    const waiting = new Promise<void>((resolve) => { release = resolve; });
    const writing = new Promise<void>((resolve) => { started = resolve; });
    const write = vi.spyOn(platform, "saveTextAtomic").mockImplementation(async () => {
      started();
      await waiting;
    });
    const save = useDocuments.getState().save(docId);
    await writing;
    const newer = loadScene(sampleJson({ rectX: 222 }));
    useDocuments.getState().applyChange(docId, { viewId: editableViewId(docId), ...newer });
    useDocuments.getState().flush(docId);
    release();
    expect(await save).toBe(true);
    expect(useDocuments.getState().docs[docId].elements[0].x).toBe(222);
    expect(useDocuments.getState().docs[docId].dirty).toBe(true);
    write.mockRestore();
  });

  it("keeps a tab open when a newer edit arrives during close-and-save", async () => {
    platform.__seed!(path, sampleJson());
    const { docId } = await useDocuments.getState().openPath(path);
    useDocuments.getState().applyChange(docId, { viewId: editableViewId(docId), ...loadScene(sampleJson({ rectX: 111 })) });
    useDocuments.getState().flush(docId);
    const confirm = vi.spyOn(usePrompt.getState(), "askConfirm").mockResolvedValue(true);
    let release!: () => void;
    let started!: () => void;
    const waiting = new Promise<void>((resolve) => { release = resolve; });
    const writing = new Promise<void>((resolve) => { started = resolve; });
    const write = vi.spyOn(platform, "saveTextAtomic").mockImplementation(async () => {
      started();
      await waiting;
    });
    const close = useDocuments.getState().closeDoc(docId);
    await writing;
    useDocuments.getState().applyChange(docId, { viewId: editableViewId(docId), ...loadScene(sampleJson({ rectX: 222 })) });
    release();
    await close;
    expect(useDocuments.getState().docs[docId]?.elements[0].x).toBe(222);
    expect(useDocuments.getState().docs[docId]?.dirty).toBe(true);
    write.mockRestore();
    confirm.mockRestore();
  });

  it("preserves newer edits while Save As writes an older snapshot", async () => {
    platform.__seed!(path, sampleJson());
    const { docId } = await useDocuments.getState().openPath(path);
    useDocuments.getState().applyChange(docId, { viewId: editableViewId(docId), ...loadScene(sampleJson({ rectX: 111 })) });
    useDocuments.getState().flush(docId);
    let release!: () => void;
    let started!: () => void;
    const waiting = new Promise<void>((resolve) => { release = resolve; });
    const writing = new Promise<void>((resolve) => { started = resolve; });
    const write = vi.spyOn(platform, "saveTextAtomic").mockImplementation(async () => {
      started();
      await waiting;
    });
    const save = useDocuments.getState().saveAs(docId, "/phase0/copy.excalidraw");
    await writing;
    useDocuments.getState().applyChange(docId, { viewId: editableViewId(docId), ...loadScene(sampleJson({ rectX: 222 })) });
    useDocuments.getState().flush(docId);
    release();
    expect(await save).toBe(true);
    expect(useDocuments.getState().docs[docId].elements[0].x).toBe(222);
    expect(useDocuments.getState().docs[docId].dirty).toBe(true);
    write.mockRestore();
  });

  it("serializes overlapping saves so an older write cannot finish last", async () => {
    platform.__seed!(path, sampleJson());
    const { docId } = await useDocuments.getState().openPath(path);
    const input = (x: number) => ({ viewId: editableViewId(docId), ...loadScene(sampleJson({ rectX: x })) });
    useDocuments.getState().applyChange(docId, input(111));
    useDocuments.getState().flush(docId);
    let release!: () => void;
    let started!: () => void;
    const waiting = new Promise<void>((resolve) => { release = resolve; });
    const writing = new Promise<void>((resolve) => { started = resolve; });
    const originalWrite = platform.saveTextAtomic.bind(platform);
    const write = vi.spyOn(platform, "saveTextAtomic").mockImplementation(async (file, content) => {
      if (write.mock.calls.length === 1) {
        started();
        await waiting;
      }
      await originalWrite(file, content);
    });
    const first = useDocuments.getState().save(docId);
    await writing;
    useDocuments.getState().applyChange(docId, input(222));
    useDocuments.getState().flush(docId);
    const second = useDocuments.getState().save(docId);
    // Let the second save pass its asynchronous external-change check.
    await new Promise((resolve) => setTimeout(resolve, 20));
    const writesBeforeRelease = write.mock.calls.length;
    release();
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(writesBeforeRelease).toBe(1);
    expect(loadScene(readFixture()).elements[0].x).toBe(222);
    expect(useDocuments.getState().docs[docId].dirty).toBe(false);
    write.mockRestore();
  });
});
