import { expect, test } from "@playwright/test";
import { bootSeeded, readFs, splitSideBySide } from "./helpers";

test("shows five compact accessible palette columns at the standard sidebar width", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  const items = page.locator(".shapes-grid").first().locator(".shape-item");
  await expect(items).toHaveCount(7);
  const boxes = await Promise.all((await items.all()).map((item) => item.boundingBox()));
  expect(boxes.slice(0, 5).every((box) => box && box.y === boxes[0]!.y)).toBe(true);
  expect(boxes[5]!.y).toBeGreaterThan(boxes[0]!.y);
  await expect(page.getByRole("button", { name: "Insert Rounded rectangle" })).toHaveAttribute("title", "Rounded rectangle");
});

test("drags a shape even when native WebView consumes HTML drop events", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  const item = page.getByRole("button", { name: "Insert Rectangle" });
  await expect(item).toBeEnabled();
  await page.evaluate(() => {
    window.addEventListener("drop", (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    }, { capture: true });
  });
  const source = (await item.boundingBox())!;
  const pane = (await page.locator(".pane.active").boundingBox())!;
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(pane.x + pane.width * 0.7, pane.y + pane.height * 0.7, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
});

test("searches available libraries without changing activation", async ({ page }) => {
  await bootSeeded(page);
  await page.getByRole("button", { name: "More shapes" }).click();
  // The picker is grouped: Bundled and Optional sections with disclosure.
  await expect(
    page.locator(".library-group > summary").filter({ hasText: "Bundled" }),
  ).toBeVisible();
  await expect(
    page.locator(".library-group > summary").filter({ hasText: "Optional" }),
  ).toContainText("0 of 4 installed");
  const search = page.getByRole("searchbox", { name: "Search libraries" });
  await search.fill("flowchart");
  await expect(page.getByRole("checkbox", { name: "Flowchart" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Infrastructure" })).toHaveCount(0);
  await search.fill("not a library");
  await expect(page.getByText("No matching libraries.")).toBeVisible();
  await search.clear();
  await expect(page.getByRole("checkbox", { name: "Infrastructure" })).toBeChecked();
});

test("disabling a library keeps shapes already inserted into the document", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => localStorage.setItem("loupe.shapeLibraries", JSON.stringify(["infrastructure"])));
  await page.reload();
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await page.getByLabel("Search shapes").fill("database");
  await page.getByRole("button", { name: "Insert Database" }).click();
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(1);
  // Disable the library in the Libraries view
  await page.getByRole("button", { name: "More shapes" }).click();
  await page.getByRole("checkbox", { name: "Infrastructure" }).uncheck();
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  // palette removed from the sidebar…
  await expect(page.getByRole("button", { name: "Insert Database" })).toHaveCount(0);
  // …but the saved document still owns its embedded shape
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(saved.elements.filter((e: { type: string }) => e.type === "image")).toHaveLength(1);
  expect(Object.keys(saved.files)).toHaveLength(1);
  // re-enable restores availability
  await page.getByRole("button", { name: "More shapes" }).click();
  await page.getByRole("checkbox", { name: "Infrastructure" }).check();
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await page.getByLabel("Search shapes").fill("database");
  await expect(page.getByRole("button", { name: "Insert Database" })).toBeVisible();
});

test("uses additional infrastructure symbols offline with an existing library selection", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => localStorage.setItem("loupe.shapeLibraries", JSON.stringify(["infrastructure"])));
  await page.reload();
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await context.setOffline(true);
  await page.getByLabel("Search shapes").fill("object bucket");
  await page.getByRole("button", { name: "Insert Object storage" }).click();
  await page.getByLabel("Search shapes").fill("serverless function");
  await page.getByRole("button", { name: "Insert Cloud function" }).dragTo(page.locator(".pane.active"), { targetPosition: { x: 200, y: 200 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(3);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(2);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(saved.elements.filter((element: { type: string }) => element.type === "image")).toHaveLength(2);
  expect(Object.values(saved.files).every((file) => (file as { dataURL: string }).dataURL.startsWith("data:image/svg+xml;base64,"))).toBe(true);
});

test("inserts editable rounded rectangles from the sidebar by click and drag", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await context.setOffline(true);
  await page.getByLabel("Search shapes").fill("rounded rectangle");
  const shape = page.getByRole("button", { name: "Insert Rounded rectangle" });
  await shape.click();
  await shape.dragTo(page.locator(".pane.active"), { targetPosition: { x: 200, y: 200 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(3);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).elements.length).toBe(3);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  const inserted = saved.elements.filter((element: { id: string }) => element.id !== "rect_alpha");
  expect(inserted).toHaveLength(2);
  expect(inserted.every((element: { type: string; roundness: { type: number } }) =>
    element.type === "rectangle" && element.roundness?.type === 3)).toBe(true);
  expect(Object.keys(saved.files ?? {})).toHaveLength(0);
});

test("inserts and edits a native text label from the sidebar", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await context.setOffline(true);
  await page.getByLabel("Search shapes").fill("text");
  await page.getByRole("button", { name: "Insert Text", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  const point = await page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab;
    const api = paneRegistry.get(`view_${tab}`)!.api;
    const text = api.getSceneElements().find((element: { type: string }) => element.type === "text")!;
    const state = api.getAppState();
    return {
      x: (text.x + text.width / 2 + state.scrollX) * state.zoom.value + state.offsetLeft,
      y: (text.y + text.height / 2 + state.scrollY) * state.zoom.value + state.offsetTop,
    };
  });
  await page.mouse.dblclick(point.x, point.y);
  const editor = page.locator(".excalidraw textarea").first();
  await expect(editor).toBeVisible();
  await editor.fill("Architecture");
  await page.keyboard.press("Escape");
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).elements
    .some((element: { type: string; text?: string }) => element.type === "text" && element.text === "Architecture")).toBe(true);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(Object.keys(saved.files ?? {})).toHaveLength(0);
});

test("centers dragged text at the canvas drop point", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  const pane = page.locator(".pane.active");
  const box = (await pane.boundingBox())!;
  const point = { x: box.x + box.width * 0.7, y: box.y + box.height * 0.7 };
  const expected = await page.evaluate(async ({ x, y }) => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab;
    const state = paneRegistry.get(`view_${tab}`)!.api.getAppState();
    return { x: (x - state.offsetLeft) / state.zoom.value - state.scrollX,
      y: (y - state.offsetTop) / state.zoom.value - state.scrollY };
  }, point);
  await page.getByRole("button", { name: "Insert Text", exact: true }).dragTo(pane, {
    targetPosition: { x: point.x - box.x, y: point.y - box.y },
  });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).elements.length).toBe(2);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  const text = saved.elements.find((element: { type: string }) => element.type === "text");
  expect(Math.abs(text.x + text.width / 2 - expected.x)).toBeLessThan(2);
  expect(Math.abs(text.y + text.height / 2 - expected.y)).toBeLessThan(2);
});

test("uses additional Flowchart symbols with an existing library preference", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => localStorage.setItem("loupe.shapeLibraries", JSON.stringify(["flowchart"])));
  await page.reload();
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await context.setOffline(true);
  await page.getByLabel("Search shapes").fill("manual input");
  await page.getByRole("button", { name: "Insert Manual input" }).click();
  await page.getByLabel("Search shapes").fill("off page");
  await page.getByRole("button", { name: "Insert Off-page connector" }).dragTo(page.locator(".pane.active"), { targetPosition: { x: 200, y: 200 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(3);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(2);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(saved.elements.filter((element: { type: string }) => element.type === "image")).toHaveLength(2);
  expect(Object.values(saved.files).every((file) => (file as { dataURL: string }).dataURL.startsWith("data:image/svg+xml;base64,"))).toBe(true);
});

test("enables and inserts network devices offline without external requests", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => localStorage.setItem("loupe.shapeLibraries", JSON.stringify(["infrastructure"])));
  await page.reload();
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await page.getByRole("button", { name: "More shapes" }).click();
  const checkbox = page.getByRole("checkbox", { name: "Network devices" });
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  const external: string[] = [];
  page.on("request", (request) => {
    if (!["localhost", "127.0.0.1"].includes(new URL(request.url()).hostname)) external.push(request.url());
  });
  await context.setOffline(true);
  await page.getByLabel("Search shapes").fill("wireless ap");
  await page.getByRole("button", { name: "Insert Wireless access point" }).click();
  await page.getByLabel("Search shapes").fill("ethernet switch");
  await page.getByRole("button", { name: "Insert Network switch" }).dragTo(page.locator(".pane.active"), { targetPosition: { x: 200, y: 200 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(3);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(2);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(Object.values(saved.files).every((file) => (file as { dataURL: string }).dataURL.startsWith("data:image/svg+xml;base64,"))).toBe(true);
  expect(external).toEqual([]);
  await context.setOffline(false);
  await page.reload();
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByRole("checkbox", { name: "Network devices" })).toBeChecked();
});

test("enables UML basics and inserts searched symbols offline", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => localStorage.setItem("loupe.shapeLibraries", JSON.stringify(["infrastructure"])));
  await page.reload();
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await page.getByRole("button", { name: "More shapes" }).click();
  const library = page.getByRole("checkbox", { name: "UML basics" });
  await expect(library).not.toBeChecked();
  await library.check();
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await context.setOffline(true);
  await page.getByLabel("Search shapes").fill("use case actor");
  await page.getByRole("button", { name: "Insert UML actor" }).click();
  await page.getByLabel("Search shapes").fill("class diagram");
  await page.getByRole("button", { name: "Insert UML class", exact: true }).dragTo(page.locator(".pane.active"), { targetPosition: { x: 200, y: 200 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(3);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(2);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(saved.elements.filter((element: { type: string }) => element.type === "image")).toHaveLength(2);
  expect(Object.values(saved.files).every((file) => (file as { dataURL: string }).dataURL.startsWith("data:image/svg+xml;base64,"))).toBe(true);
  await context.setOffline(false);
  await page.reload();
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByRole("checkbox", { name: "UML basics" })).toBeChecked();
});

test("enables flowchart symbols and embeds searched symbols offline", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => localStorage.setItem("loupe.shapeLibraries", JSON.stringify(["infrastructure"])));
  await page.reload();
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await page.getByRole("button", { name: "More shapes" }).click();
  const checkbox = page.getByRole("checkbox", { name: "Flowchart" });
  await expect(checkbox).toBeVisible();
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await context.setOffline(true);
  await page.getByLabel("Search shapes").fill("input output");
  await page.getByRole("button", { name: "Insert Input / output" }).click();
  await page.getByLabel("Search shapes").fill("document");
  await page.getByRole("button", { name: "Insert Flowchart document" }).dragTo(page.locator(".pane.active"), { targetPosition: { x: 200, y: 200 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(3);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(2);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(saved.elements.filter((element: { type: string }) => element.type === "image")).toHaveLength(2);
  expect(Object.values(saved.files).every((file) => (file as { dataURL: string }).dataURL.startsWith("data:image/svg+xml;base64,"))).toBe(true);
  await context.setOffline(false);
  await page.reload();
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByRole("checkbox", { name: "Flowchart" })).toBeChecked();
  await page.getByRole("checkbox", { name: "Flowchart" }).uncheck();
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await page.getByLabel("Search shapes").fill("document");
  await expect(page.getByRole("button", { name: "Insert Flowchart document" })).toHaveCount(0);
});

test("adds editable line and arrow from the sidebar and persists their geometry", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await context.setOffline(true);
  await page.getByLabel("Search shapes").fill("line");
  await page.getByRole("button", { name: "Insert Line", exact: true }).click();
  await page.getByLabel("Search shapes").fill("arrow");
  const pane = page.locator(".pane.active");
  await page.getByRole("button", { name: "Insert Arrow", exact: true }).dragTo(pane, { targetPosition: { x: 200, y: 200 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(3);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).elements.length).toBe(3);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  const line = saved.elements.find((element: { type: string }) => element.type === "line");
  const arrow = saved.elements.find((element: { type: string }) => element.type === "arrow");
  expect(line.points).toEqual([[0, 0], [120, 0]]);
  expect(arrow.points).toHaveLength(2);
  expect(Math.abs(arrow.points[0][0])).toBeLessThan(2);
  expect(Math.abs(arrow.points[1][0] - 120)).toBeLessThan(2);
  expect(arrow.endArrowhead).toBe("arrow");
  expect(Object.keys(saved.files ?? {})).toHaveLength(0);
});

test("inserts searchable native general shapes by click and drag", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await page.getByLabel("Search shapes").fill("rectangle");
  await page.getByRole("button", { name: "Insert Rectangle" }).click();
  await page.getByLabel("Search shapes").fill("diamond");
  const pane = page.locator(".pane.active");
  await page.getByRole("button", { name: "Insert Diamond" }).dragTo(pane, { targetPosition: { x: 200, y: 200 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(3);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).elements.length).toBe(3);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(saved.elements.map((element: { type: string }) => element.type)).toEqual(expect.arrayContaining(["rectangle", "diamond"]));
  expect(Object.keys(saved.files ?? {})).toHaveLength(0);
});

test("searches and inserts shapes from the sidebar rather than the toolbar", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  const sidebar = page.getByRole("complementary", { name: "Shapes" });
  await expect(sidebar).toBeVisible();
  await expect(page.getByRole("toolbar").getByLabel("Search symbols")).toHaveCount(0);
  await sidebar.getByLabel("Search shapes").fill("message broker");
  const item = sidebar.getByRole("button", { name: "Insert Message queue" });
  await expect(item).toBeVisible();
  await item.click();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(1);
  await sidebar.getByRole("button", { name: "Close Shapes" }).click();
  await expect(sidebar).toHaveCount(0);
  await page.getByRole("button", { name: "Toggle Shapes sidebar" }).click();
  await expect(sidebar).toBeVisible();
});

test("dragging a shape embeds it at the drop position", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  const item = page.getByRole("button", { name: "Insert Database" });
  await expect(item).toBeEnabled();
  const pane = page.locator(".pane.active");
  const box = (await pane.boundingBox())!;
  const point = { x: box.x + box.width * 0.7, y: box.y + box.height * 0.7 };
  const expected = await page.evaluate(async ({ x, y }) => {
    const path = "/src/lib/paneRegistry.ts";
    const mod = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab;
    const state = mod.paneRegistry.get(`view_${tab}`)!.api.getAppState();
    return { x: (x - state.offsetLeft) / state.zoom.value - state.scrollX - 60,
      y: (y - state.offsetTop) / state.zoom.value - state.scrollY - 60 };
  }, point);
  await item.dragTo(pane, { targetPosition: { x: point.x - box.x, y: point.y - box.y } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(1);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  const image = saved.elements.find((el: { type: string }) => el.type === "image");
  expect(Math.abs(image.x - expected.x)).toBeLessThan(2);
  expect(Math.abs(image.y - expected.y)).toBeLessThan(2);
  expect(saved.files[image.fileId].dataURL).toMatch(/^data:image\/svg\+xml;base64,/);
});

test("dropping on a read-only split does not modify the document", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await splitSideBySide(page);
  const target = page.locator('.pane.active[data-readonly="true"]');
  await expect(target).toBeVisible();
  await page.locator(".group").first().locator(".tab").click();
  const item = page.getByRole("button", { name: "Insert Database" });
  await expect(item).toBeEnabled();
  await item.dragTo(target, { targetPosition: { x: 100, y: 200 } });
  await page.locator(".group").first().locator(".tab").click();
  await page.getByRole("button", { name: "Insert Rectangle" }).dragTo(target, { targetPosition: { x: 100, y: 200 } });
  await page.locator(".group").first().locator(".tab").click();
  await page.getByRole("button", { name: "Insert Arrow", exact: true }).dragTo(target, { targetPosition: { x: 100, y: 200 } });
  await page.locator(".group").first().locator(".tab").click();
  await page.getByRole("button", { name: "Insert Text", exact: true }).dragTo(target, { targetPosition: { x: 100, y: 200 } });
  await page.locator(".group").first().locator(".tab").click();
  await page.getByRole("button", { name: "Insert Rounded rectangle" }).dragTo(target, { targetPosition: { x: 100, y: 200 } });
  await expect(page.locator('.pane.active[data-readonly="true"]')).toHaveCount(1);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).elements.length).toBe(1);
  expect(await page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(1);
});

test("chooses local libraries, searches and inserts while offline, and remembers the selection", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.getByRole("button", { name: "Insert Database" })).toBeEnabled();
  await context.setOffline(true);
  const externalRequests: string[] = [];
  page.on("request", (request) => {
    if (!["localhost", "127.0.0.1"].includes(new URL(request.url()).hostname)) externalRequests.push(request.url());
  });
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByRole("heading", { name: "Libraries" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Infrastructure" }).uncheck();
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await expect(page.getByRole("button", { name: "Insert Database" })).toHaveCount(0);
  await page.getByLabel("Search shapes").fill("routing");
  await page.getByRole("button", { name: "Insert Gateway" }).click();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(1);
  expect(externalRequests).toEqual([]);
  await context.setOffline(false);
  await page.reload();
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByRole("checkbox", { name: "Infrastructure" })).not.toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Network and security" })).toBeChecked();
  await page.getByRole("checkbox", { name: "Infrastructure" }).check();
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await expect(page.getByRole("button", { name: "Insert Database" })).toBeVisible();
});

test("shows a recovery hint when every library is disabled", async ({ page }) => {
  await bootSeeded(page);
  await page.getByRole("button", { name: "More shapes" }).click();
  await page.getByRole("checkbox", { name: "Infrastructure" }).uncheck();
  await page.getByRole("checkbox", { name: "Network and security" }).uncheck();
  await page.getByRole("checkbox", { name: "Technology basics" }).uncheck();
  await page.getByRole("checkbox", { name: "Flowchart" }).uncheck();
  await page.getByRole("checkbox", { name: "UML basics" }).uncheck();
  await page.getByRole("checkbox", { name: "Network devices" }).uncheck();
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await expect(page.getByRole("button", { name: "Insert Rectangle" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Insert Database" })).toHaveCount(0);
  await page.getByRole("button", { name: "More shapes" }).click();
  await page.getByRole("checkbox", { name: "Infrastructure" }).check();
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await expect(page.getByRole("button", { name: "Insert Database" })).toBeVisible();
});

test("searches and embeds a bundled technology symbol while offline", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await context.setOffline(true);
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByText(/Loupe original · MIT · .* bytes/)).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Technology basics" })).toBeChecked();
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await page.getByLabel("Search shapes").fill("container");
  await page.getByRole("button", { name: "Insert Container" }).click();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(1);
});
