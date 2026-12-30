import { expect, test } from "@playwright/test";
import { bootSeeded, readFs } from "./helpers";

const source = "graph TD\n  A[Client] --> B[Gateway]\n";
const edited = "graph LR\n  A --> C\n";

test("previews a limited Mermaid flowchart offline without altering source", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate((text) => {
    window.__loupe!.__seedFile("/docs/flow.mmd", text);
    window.__loupe!.openPaths(["/docs/flow.mmd"]);
  }, source);
  await expect(page.getByLabel("Mermaid source")).toHaveValue(source);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Show preview" }).click();
  const preview = page.getByRole("region", { name: "Mermaid preview" });
  await expect(preview.getByRole("img", { name: "Flowchart: Client → Gateway" })).toBeVisible();
  await page.getByLabel("Mermaid source").fill("graph LR\n A[Start] --> B[Finish]\n");
  await expect(preview.getByRole("img", { name: "Flowchart: Start → Finish" })).toBeVisible();
  await page.getByLabel("Mermaid source").fill("flowchart TB\n A[Start] --> B[Middle] --> C[Finish]\n");
  await expect(preview.getByRole("img", { name: "Flowchart: Start → Middle → Finish" })).toBeVisible();
  await page.getByLabel("Mermaid source").fill("graph LR\n A[Only]\n");
  await expect(preview.getByRole("img", { name: "Flowchart: Only" })).toBeVisible();
  await page.getByLabel("Mermaid source").fill("graph RL\n A[First] --> B[Second]\n");
  const first = preview.getByText("First", { exact: true });
  const second = preview.getByText("Second", { exact: true });
  await expect(first).toBeVisible();
  await expect(second).toBeVisible();
  expect((await first.boundingBox())!.x).toBeGreaterThan((await second.boundingBox())!.x);
  await expect(preview.getByText("←")).toBeVisible();
  await page.getByLabel("Mermaid source").fill("graph BT\n A[First] --> B[Second]\n");
  await expect(preview.getByText("↑")).toBeVisible();
  expect((await first.boundingBox())!.y).toBeGreaterThan((await second.boundingBox())!.y);
  await page.getByLabel("Mermaid source").fill(`graph RL\n ${Array.from({ length: 20 }, (_, i) => `N${i}`).join(" --> ")}\n`);
  await expect(preview.getByRole("img", { name: /Flowchart: N0 → N1/ })).toBeAttached();
  const scrolling = await preview.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
    const node = Array.from(element.querySelectorAll(".mermaid-preview-node")).find((item) => item.textContent === "N0")!;
    const a = node.getBoundingClientRect();
    const b = element.getBoundingClientRect();
    return { scrollable: element.scrollWidth > element.clientWidth, visible: a.left >= b.left && a.right <= b.right };
  });
  expect(scrolling).toEqual({ scrollable: true, visible: true });
  const unsupported = 'graph TD\n A[<img src="https://example.com/a">] --> B\n';
  await page.getByLabel("Mermaid source").fill(unsupported);
  await expect(preview.getByRole("status")).toContainText("Preview unavailable");
  await expect(preview.locator("img")).toHaveCount(0);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(() => readFs(page, "/docs/flow.mmd")).toBe(unsupported);
});

test("opens, edits and saves a .mermaid source as an .mmd copy", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate((text) => {
    window.__loupe!.__seedFile("/docs/diagram.MERMAID", text);
    window.__loupe!.openPaths(["/docs/diagram.MERMAID"]);
  }, source);
  const editor = page.getByLabel("Mermaid source");
  await expect(editor).toHaveValue(source);
  await editor.fill(edited);
  const saved = await page.evaluate(async () => {
    const path = "/src/store/documents.ts";
    const { useDocuments } = await import(/* @vite-ignore */ path);
    const store = useDocuments.getState();
    const doc = Object.values(store.docs).find((item: any) => item.path === "/docs/diagram.MERMAID") as any;
    return store.saveAs(doc.id, "/docs/diagram-copy.mmd");
  });
  expect(saved).toBe(true);
  expect(await readFs(page, "/docs/diagram-copy.mmd")).toBe(edited);
  expect(await readFs(page, "/docs/diagram.MERMAID")).toBe(source);
  await page.getByRole("button", { name: "Close diagram-copy.mmd" }).click();
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/diagram-copy.mmd"]));
  await expect(page.getByLabel("Mermaid source")).toHaveValue(edited);
});

test("HTML5 drop opens Mermaid files in the browser fallback and sets read-only state", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["graph TD\n A[Drop] --> B[Edit]\n"], "dropped.mmd", { type: "text/plain" }));
    document.querySelector(".app")!.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true }));
  });
  await expect(page.getByLabel("Mermaid source")).toHaveValue("graph TD\n A[Drop] --> B[Edit]\n");
  await expect(page.locator('[data-engine="mermaid"]')).toHaveAttribute("data-readonly", "false");
  await page.evaluate(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["<svg xmlns='http://www.w3.org/2000/svg'></svg>"], "shape.svg", { type: "image/svg+xml" }));
    document.querySelector(".app")!.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true }));
  });
  await expect(page.locator(".tab")).toHaveCount(1);
});

test("saves a Mermaid copy in its own format and refuses cross-format destinations", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate((text) => {
    window.__loupe!.__seedFile("/docs/flow.mmd", text);
    window.__loupe!.openPaths(["/docs/flow.mmd"]);
  }, source);
  await page.getByLabel("Mermaid source").fill(edited);
  const result = await page.evaluate(async () => {
    const path = "/src/store/documents.ts";
    const { useDocuments } = await import(/* @vite-ignore */ path);
    const store = useDocuments.getState();
    const doc = Object.values(store.docs).find((item: any) => item.path === "/docs/flow.mmd") as any;
    return store.saveAs(doc.id, "/docs/alpha.excalidraw");
  });
  expect(result).toBe(false);
  expect(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).type).toBe("excalidraw");
  await expect(page.getByText(/destination extension must match/i)).toBeVisible();
  const saved = await page.evaluate(async () => {
    const path = "/src/store/documents.ts";
    const { useDocuments } = await import(/* @vite-ignore */ path);
    const store = useDocuments.getState();
    const doc = Object.values(store.docs).find((item: any) => item.path === "/docs/flow.mmd") as any;
    return store.saveAs(doc.id, "/docs/copy.MMD");
  });
  expect(saved).toBe(true);
  expect(await readFs(page, "/docs/copy.MMD")).toBe(edited);
  expect(await readFs(page, "/docs/flow.mmd")).toBe(source);
});

test("opens an uppercase Mermaid file from the open dialog and preserves its source", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(async (text) => {
    window.__loupe!.__seedFile("/docs/flow.MMD", text);
    const path = "/src/lib/platform.ts";
    const platform = await import(/* @vite-ignore */ path);
    platform.__queueOpenDialogResult(["/docs/flow.MMD"]);
  }, source);
  await page.getByTitle("Open… (⌘O)").click();
  await expect(page.getByLabel("Mermaid source")).toHaveValue(source);
  await page.getByLabel("Mermaid source").fill(edited);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(() => readFs(page, "/docs/flow.MMD")).toBe(edited);
});

test("opens, edits, saves and reopens native Mermaid source", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate((text) => {
    window.__loupe!.__seedFile("/docs/flow.mmd", text);
    window.__loupe!.openPaths(["/docs/flow.mmd"]);
  }, source);
  await expect(page.locator(".tab")).toHaveCount(1);

  const editor = page.getByLabel("Mermaid source");
  await expect(editor).toBeVisible();
  await expect(editor).toHaveValue(source);

  await editor.fill(edited);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(() => readFs(page, "/docs/flow.mmd")).toBe(edited);

  await page.getByRole("button", { name: "Close flow.mmd" }).click();
  await expect(page.locator(".tab")).toHaveCount(0);

  await page.evaluate(() => window.__loupe!.openPaths(["/docs/flow.mmd"]));
  await expect(page.getByLabel("Mermaid source")).toHaveValue(edited);
  await expect.poll(() =>
    page.evaluate(() => window.__loupe!.__state().docs[0].dirty),
  ).toBe(false);
});

test("keeps Excalidraw and Mermaid documents independently editable", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate((text) => {
    window.__loupe!.__seedFile("/docs/flow.mmd", text);
    window.__loupe!.openPaths(["/docs/alpha.excalidraw", "/docs/flow.mmd"]);
  }, source);
  await expect(page.locator(".tab")).toHaveCount(2);
  await expect(page.locator('[data-engine="mermaid"]')).toHaveCount(1);
  await expect(page.locator(".pane .excalidraw")).toHaveCount(1);

  await page.getByLabel("Mermaid source").fill(edited);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(() => readFs(page, "/docs/flow.mmd")).toBe(edited);

  const alpha = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(alpha.type).toBe("excalidraw");
  expect(alpha.elements).toHaveLength(1);
  expect(alpha.elements[0].x).toBe(10);
});

test("disables Excalidraw-only commands for a Mermaid document", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate((text) => {
    window.__loupe!.__seedFile("/docs/flow.mmd", text);
    window.__loupe!.openPaths(["/docs/flow.mmd"]);
  }, source);
  await expect(page.locator(".tab")).toHaveCount(1);
  // Secondary exports live in the overflow menu and stay disabled for Mermaid.
  await page.getByRole("button", { name: "More actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Export PNG" })).toBeDisabled();
  await expect(page.getByRole("menuitem", { name: "Export SVG" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Import SVG" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Insert Database" })).toBeDisabled();
  await expect(page.getByTitle("Save (⌘S)")).toBeEnabled();
});

test("rejects binary content in a .mmd file without modifying it", async ({ page }) => {
  await bootSeeded(page);
  const binary = `broken${String.fromCharCode(0)}file`;
  await page.evaluate((text) => {
    window.__loupe!.__seedFile("/docs/broken.mmd", text);
    window.__loupe!.openPaths(["/docs/broken.mmd"]);
  }, binary);
  await expect(page.getByText(/not valid text|Could not open/)).toBeVisible();
  expect(await readFs(page, "/docs/broken.mmd")).toBe(binary);
  expect(await page.locator(".tab").count()).toBe(0);
});
