import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDocuments } from "./documents";
import { useWorkspace } from "./workspace";
import { platform } from "../lib/platform";
import { loadScene } from "../lib/excalidrawIO";
import { sampleJson } from "../test/fixtures";
import { usePrompt } from "./promptStore";

const path = "/phase0/fixture.excalidraw";
const readFixture = () =>
  (JSON.parse(localStorage.getItem("loupe.fs") ?? "{}") as Record<string, string>)[path];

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

  it("preserves an unsupported recovery draft and refuses to open over it", async () => {
    platform.__seed!(path, sampleJson());
    const draft = JSON.stringify({ ...JSON.parse(sampleJson()), version: 99999 });
    await platform.draftSave(path, draft);
    const result = await useDocuments.getState().openPath(path);
    expect(result.error).toContain("preserved");
    expect(await platform.draftLoad(path)).toBe(draft);
    expect(Object.keys(useDocuments.getState().docs)).toHaveLength(0);
  });

  it("preserves newer edits made while an earlier save is in flight", async () => {
    platform.__seed!(path, sampleJson());
    const { docId } = await useDocuments.getState().openPath(path);
    const first = loadScene(sampleJson({ rectX: 111 }));
    useDocuments.getState().applyChange(docId, { viewId: "left", ...first });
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
    useDocuments.getState().applyChange(docId, { viewId: "left", ...newer });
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
    useDocuments.getState().applyChange(docId, { viewId: "left", ...loadScene(sampleJson({ rectX: 111 })) });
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
    useDocuments.getState().applyChange(docId, { viewId: "left", ...loadScene(sampleJson({ rectX: 222 })) });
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
    useDocuments.getState().applyChange(docId, { viewId: "left", ...loadScene(sampleJson({ rectX: 111 })) });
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
    useDocuments.getState().applyChange(docId, { viewId: "left", ...loadScene(sampleJson({ rectX: 222 })) });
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
    const input = (x: number) => ({ viewId: "left", ...loadScene(sampleJson({ rectX: x })) });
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
