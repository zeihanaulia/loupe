import { expect, test } from "@playwright/test";
import { bootSeeded, readFs } from "./helpers";

/**
 * Functional shell-parity coverage (diagrams.net-style editor):
 * top bar, zoom controls, contextual inspector, capability awareness,
 * canvas viewport preservation.
 */

async function openScene(page: import("@playwright/test").Page) {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.getByRole("button", { name: "Insert Rectangle" })).toBeEnabled();
}

async function activeAppState(page: import("@playwright/test").Page) {
  return page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const mod = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const api = mod.paneRegistry.get(`view_${tab}`)!.api;
    const state = api.getAppState();
    return {
      zoom: state.zoom.value,
      scrollX: state.scrollX,
      scrollY: state.scrollY,
      grid: !!state.gridModeEnabled,
      selectionIds: api.getSceneElements().length,
    };
  });
}

async function clickElementCenter(page: import("@playwright/test").Page, type: string) {
  const point = await page.evaluate(async (elementType) => {
    const path = "/src/lib/paneRegistry.ts";
    const mod = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const api = mod.paneRegistry.get(`view_${tab}`)!.api;
    const el = api.getSceneElements().find((e: { type: string }) => e.type === elementType)!;
    const s = api.getAppState();
    return {
      x: (el.x + el.width / 2 + s.scrollX) * s.zoom.value + s.offsetLeft,
      y: (el.y + el.height / 2 + s.scrollY) * s.zoom.value + s.offsetTop,
    };
  }, type);
  await page.mouse.click(point.x, point.y);
}

test("quick connect binds two embedded shapes and saves the arrow", async ({ page }) => {
  await openScene(page);
  const pane = page.locator(".pane.active");
  await page.getByRole("button", { name: "Insert Database" }).dragTo(pane, { targetPosition: { x: 250, y: 350 } });
  await page.getByRole("button", { name: "Insert Server", exact: true }).dragTo(pane, { targetPosition: { x: 600, y: 350 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(3);
  const scene = await page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const api = paneRegistry.get(`view_${tab}`)!.api;
    const images = api.getSceneElements().filter((element: { type: string }) => element.type === "image");
    const state = api.getAppState();
    const screen = (el: (typeof images)[number]) => ({
      x: (el.x + el.width / 2 + state.scrollX) * state.zoom.value + state.offsetLeft,
      y: (el.y + el.height / 2 + state.scrollY) * state.zoom.value + state.offsetTop,
    });
    return { source: screen(images[0]), target: screen(images[1]), sourceId: images[0].id, targetId: images[1].id, targetX: images[1].x };
  });
  await page.mouse.click(scene.source.x, scene.source.y);
  const handle = page.getByRole("button", { name: "Connect right" });
  await expect(handle).toBeVisible();
  const rect = (await handle.boundingBox())!;
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(scene.target.x, scene.target.y, { steps: 12 });
  await page.mouse.up();
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => {
    const contents = await readFs(page, "/docs/alpha.excalidraw");
    const elements = contents ? JSON.parse(contents).elements : [];
    return elements.some((element: { type: string; startBinding?: { elementId: string }; endBinding?: { elementId: string } }) =>
      element.type === "arrow" && element.startBinding?.elementId === scene.sourceId && element.endBinding?.elementId === scene.targetId);
  }).toBe(true);
  const arrowBeforeMove = await page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const arrow = paneRegistry.get(`view_${tab}`)!.api.getSceneElements().find((element: { type: string }) => element.type === "arrow")!;
    return JSON.stringify({ x: arrow.x, y: arrow.y, points: arrow.points });
  });
  await page.mouse.move(scene.target.x, scene.target.y);
  await page.mouse.down();
  await page.mouse.move(scene.target.x + 80, scene.target.y + 50, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const arrow = paneRegistry.get(`view_${tab}`)!.api.getSceneElements().find((element: { type: string }) => element.type === "arrow")!;
    return JSON.stringify({ x: arrow.x, y: arrow.y, points: arrow.points });
  })).not.toBe(arrowBeforeMove);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => {
    const contents = await readFs(page, "/docs/alpha.excalidraw");
    const elements = contents ? JSON.parse(contents).elements : [];
    return elements.some((element: { id: string; x: number }) => element.id === scene.targetId && element.x > scene.targetX + 40) &&
      elements.some((element: { type: string; startBinding?: { elementId: string }; endBinding?: { elementId: string } }) =>
        element.type === "arrow" && element.startBinding?.elementId === scene.sourceId && element.endBinding?.elementId === scene.targetId);
  }).toBe(true);
  await page.getByRole("button", { name: "Close alpha.excalidraw" }).click();
  await expect(page.locator(".tab")).toHaveCount(0);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0]?.elements)).toBe(4);
});

test("quick connect asks for a shape instead of connecting to a nearby shape", async ({ page }) => {
  await openScene(page);
  const pane = page.locator(".pane.active");
  await page.getByRole("button", { name: "Insert Database" }).dragTo(pane, { targetPosition: { x: 250, y: 350 } });
  await page.getByRole("button", { name: "Insert Server", exact: true }).dragTo(pane, { targetPosition: { x: 600, y: 350 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(3);
  const box = (await pane.boundingBox())!;
  await page.mouse.click(box.x + 250, box.y + 350);
  const handle = page.getByRole("button", { name: "Connect right" });
  await expect(handle).toBeVisible();
  await handle.focus();
  await page.keyboard.press("Enter");
  const chooser = page.getByRole("dialog", { name: "What comes next" });
  await expect(chooser).toBeVisible();
  expect(await page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(3);
  await chooser.getByRole("button", { name: "Step" }).click();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(5);
  await page.keyboard.press("Meta+z");
  await expect.poll(() => page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    return paneRegistry.get(`view_${tab}`)!.api.getSceneElements().length;
  })).toBe(3);
  await page.keyboard.press("Meta+Shift+z");
  await expect.poll(() => page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const arrow = paneRegistry.get(`view_${tab}`)!.api.getSceneElements().find((element: { type: string }) => element.type === "arrow");
    return !!arrow?.startBinding && !!arrow?.endBinding;
  })).toBe(true);
});

test("quick connect explicitly selects an existing target", async ({ page }) => {
  await openScene(page);
  const pane = page.locator(".pane.active");
  await page.getByRole("button", { name: "Insert Database" }).dragTo(pane, { targetPosition: { x: 250, y: 350 } });
  await page.getByRole("button", { name: "Insert Client", exact: true }).dragTo(pane, { targetPosition: { x: 430, y: 350 } });
  await page.getByRole("button", { name: "Insert Server", exact: true }).dragTo(pane, { targetPosition: { x: 600, y: 350 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(4);
  const targetId = await page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    return paneRegistry.get(`view_${tab}`)!.api.getSceneElements().filter((element: { type: string }) => element.type === "image")[2].id;
  });
  const box = (await pane.boundingBox())!;
  await page.mouse.click(box.x + 250, box.y + 350);
  await page.getByRole("button", { name: "Connect right" }).click();
  await page.getByRole("dialog", { name: "What comes next" }).getByRole("button", { name: "Connect to shape" }).click();
  await expect(page.getByText("Select a shape to connect.")).toBeVisible();
  await page.mouse.click(box.x + 600, box.y + 350);
  await expect.poll(() => page.evaluate(async (targetId) => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    return paneRegistry.get(`view_${tab}`)!.api.getSceneElements().some((element: { type: string; endBinding?: { elementId: string } }) =>
      element.type === "arrow" && element.endBinding?.elementId === targetId);
  }, targetId)).toBe(true);
});

test("quick connect can select an existing target with a keyboard", async ({ page }) => {
  await openScene(page);
  const pane = page.locator(".pane.active");
  await page.getByRole("button", { name: "Insert Database" }).dragTo(pane, { targetPosition: { x: 250, y: 350 } });
  await page.getByRole("button", { name: "Insert Server", exact: true }).dragTo(pane, { targetPosition: { x: 600, y: 350 } });
  const box = (await pane.boundingBox())!;
  await page.mouse.click(box.x + 250, box.y + 350);
  await page.getByRole("button", { name: "Connect right" }).click();
  await page.getByRole("button", { name: "Connect to shape" }).click();
  const targets = page.getByLabel("Available target shapes");
  const imageTarget = targets.getByRole("button", { name: /^image / });
  await expect(imageTarget).toHaveCount(1);
  await imageTarget.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    return paneRegistry.get(`view_${tab}`)!.api.getSceneElements().some((element: { type: string }) => element.type === "arrow");
  })).toBe(true);
});

for (const [name, type] of [["Decision", "diamond"], ["End", "rectangle"]] as const) {
  test(`quick connect creates a connected ${name} shape`, async ({ page }) => {
    await openScene(page);
    const pane = page.locator(".pane.active");
    await page.getByRole("button", { name: "Insert Database" }).dragTo(pane, { targetPosition: { x: 250, y: 350 } });
    const box = (await pane.boundingBox())!;
    await page.mouse.click(box.x + 250, box.y + 350);
    await page.getByRole("button", { name: "Connect right" }).click();
    await page.getByRole("dialog", { name: "What comes next" }).getByRole("button", { name }).click();
    await expect.poll(() => page.evaluate(async ({ name, type }) => {
      const path = "/src/lib/paneRegistry.ts";
      const { paneRegistry } = await import(/* @vite-ignore */ path);
      const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
      const elements = paneRegistry.get(`view_${tab}`)!.api.getSceneElements();
      const arrow = elements.find((element: { type: string }) => element.type === "arrow");
      const target = elements.find((element: { id: string }) => element.id === arrow?.endBinding?.elementId);
      return !!target && target.type === type && (name !== "End" || !!target.roundness);
    }, { name, type })).toBe(true);
  });
}

test("quick connect cancels without changing the document", async ({ page }) => {
  await openScene(page);
  const pane = page.locator(".pane.active");
  await page.getByRole("button", { name: "Insert Database" }).dragTo(pane, { targetPosition: { x: 250, y: 350 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  const box = (await pane.boundingBox())!;
  await page.mouse.click(box.x + 250, box.y + 350);
  await page.getByRole("button", { name: "Connect right" }).click();
  await expect(page.getByRole("dialog", { name: "What comes next" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "What comes next" })).toHaveCount(0);
  await page.getByRole("button", { name: "Connect right" }).click();
  await page.getByRole("button", { name: "Connect to shape" }).click();
  await page.mouse.click(box.x + 700, box.y + 550);
  await expect(page.getByRole("alert")).toContainText("Choose another supported shape.");
  await page.keyboard.press("Escape");
  await expect(page.getByText("Select a shape to connect.")).toHaveCount(0);
  expect(await page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
});

test("quick connect ignores drops outside the editable pane", async ({ page }) => {
  await openScene(page);
  const pane = page.locator(".pane.active");
  await page.getByRole("button", { name: "Insert Database" }).dragTo(pane, { targetPosition: { x: 250, y: 350 } });
  const box = (await pane.boundingBox())!;
  await page.mouse.click(box.x + 250, box.y + 350);
  const handle = page.getByRole("button", { name: "Connect left" });
  await expect(handle).toBeVisible();
  const start = (await handle.boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(50, 350, { steps: 12 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
});

test("moving an inserted arrow endpoint onto an embedded shape keeps the connector", async ({ page }) => {
  await openScene(page);
  await page.getByRole("button", { name: "Insert Database" }).dragTo(page.locator(".pane.active"), {
    targetPosition: { x: 300, y: 300 },
  });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByRole("button", { name: "Insert Arrow", exact: true }).click();
  const points = await page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const api = paneRegistry.get(`view_${tab}`)!.api;
    const arrow = api.getSceneElements().find((element: { type: string }) => element.type === "arrow")!;
    const target = api.getSceneElements().find((element: { type: string }) => element.type === "image")!;
    const state = api.getAppState();
    const screen = (x: number, y: number) => ({
      x: (x + state.scrollX) * state.zoom.value + state.offsetLeft,
      y: (y + state.scrollY) * state.zoom.value + state.offsetTop,
    });
    return {
      end: screen(arrow.x + arrow.points[arrow.points.length - 1][0], arrow.y + arrow.points[arrow.points.length - 1][1]),
      middle: screen(arrow.x + arrow.width / 2, arrow.y + arrow.height / 2),
      target: screen(target.x + target.width / 2, target.y + target.height / 2),
      id: arrow.id,
      before: JSON.stringify(arrow.points),
    };
  });
  await page.mouse.click(points.middle.x, points.middle.y);
  await page.mouse.move(points.end.x, points.end.y);
  await page.mouse.down();
  await page.mouse.move(points.target.x, points.target.y, { steps: 12 });
  await page.mouse.up();
  const readArrow = () => page.evaluate(async (id) => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const arrow = paneRegistry.get(`view_${tab}`)!.api.getSceneElements().find((element: { id: string }) => element.id === id);
    return arrow ? JSON.stringify(arrow.points) : null;
  }, points.id);
  await expect.poll(readArrow).not.toBe(points.before);
  expect(await readArrow()).not.toBeNull();
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => {
    const contents = await readFs(page, "/docs/alpha.excalidraw");
    return contents && JSON.parse(contents).elements.some((element: { id: string; isDeleted?: boolean }) =>
      element.id === points.id && !element.isDeleted);
  }).toBe(true);
});

test("top bar: icon toggles, editable title renames the file, search focuses sidebar", async ({ page }) => {
  await openScene(page);
  const shapesToggle = page.getByRole("button", { name: "Toggle Shapes sidebar" });
  await expect(shapesToggle).toHaveAttribute("aria-pressed", "true");
  await shapesToggle.click();
  await expect(shapesToggle).toHaveAttribute("aria-pressed", "false");
  await shapesToggle.click();
  await expect(page.getByRole("button", { name: "Insert Rectangle" })).toBeEnabled();

  await page.getByRole("button", { name: "Search shapes", exact: true }).click();
  await expect(page.locator("#shapes-search-input")).toBeFocused();

  // True rename: the file MOVES (no duplicate), recents follow, reopen works.
  const title = page.getByRole("textbox", { name: "Document title" });
  await expect(title).toHaveValue("alpha.excalidraw");
  await title.fill("renamed.excalidraw");
  await title.press("Enter");
  await expect.poll(() => readFs(page, "/docs/renamed.excalidraw")).not.toBeNull();
  await expect.poll(async () => (await readFs(page, "/docs/renamed.excalidraw")) ?? "").toContain("rect_alpha");
  expect((await readFs(page, "/docs/alpha.excalidraw")) ?? "").toBe(""); // original moved away
  await expect(title).toHaveValue("renamed.excalidraw");
  const recents = await page.evaluate(() => JSON.parse(localStorage.getItem("loupe.recent") ?? "[]") as string[]);
  expect(recents).toContain("/docs/renamed.excalidraw");
  expect(recents).not.toContain("/docs/alpha.excalidraw");
  // close and reopen the renamed file through the normal open path
  await page.getByRole("button", { name: "Close renamed.excalidraw" }).click();
  await expect(page.locator(".tab")).toHaveCount(0);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/renamed.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Insert Rectangle" })).toBeEnabled();
});

test("rename refuses an existing destination without overwriting anything", async ({ page }) => {
  await openScene(page);
  await page.evaluate(() => {
    const all = JSON.parse(localStorage.getItem("loupe.fs") ?? "{}");
    all["/docs/taken.excalidraw"] = JSON.stringify({ type: "excalidraw", version: 2, source: "x", elements: [], appState: {}, files: {} });
    localStorage.setItem("loupe.fs", JSON.stringify(all));
  });
  const title = page.getByRole("textbox", { name: "Document title" });
  await title.fill("taken.excalidraw");
  await title.press("Enter");
  await expect(page.getByRole("alert")).toContainText(/already exists/i);
  // both files intact, title reverted
  expect(JSON.parse((await readFs(page, "/docs/taken.excalidraw"))!).elements).toHaveLength(0);
  expect((await readFs(page, "/docs/alpha.excalidraw")) ?? "").toContain("rect_alpha");
  await expect(title).toHaveValue("alpha.excalidraw");
});

test("React hook order stays stable across the document lifecycle", async ({ page }) => {
  const hookErrors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && /hook/i.test(msg.text())) hookErrors.push(msg.text().slice(0, 200));
  });
  page.on("pageerror", (err) => {
    if (/hook/i.test(err.message)) hookErrors.push(err.message.slice(0, 200));
  });
  // startup without a document
  await bootSeeded(page);
  await expect(page.getByRole("toolbar", { name: "Main toolbar" })).toBeVisible();
  // open
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  // switch documents
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/beta.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(2);
  // close the active document
  await page.getByRole("button", { name: "Close beta.excalidraw" }).click();
  await expect(page.locator(".tab")).toHaveCount(1);
  // reopen
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/beta.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(2);
  await expect(page.getByRole("toolbar", { name: "Main toolbar" })).toBeVisible();
  expect(hookErrors).toEqual([]);
});

test("zoom controls: buttons change the real canvas zoom and stay in sync", async ({ page }) => {
  await openScene(page);
  const controls = page.getByRole("group", { name: "Zoom controls" });
  const before = (await activeAppState(page)).zoom;
  await controls.getByRole("button", { name: "Zoom in" }).click();
  const afterIn = (await activeAppState(page)).zoom;
  expect(afterIn).toBeGreaterThan(before);
  await expect(controls.getByText(/^\d+%$/)).toHaveText(`${Math.round(afterIn * 100)}%`);
  await controls.getByRole("button", { name: "Zoom out" }).click();
  expect((await activeAppState(page)).zoom).toBeLessThan(afterIn);
  await controls.getByRole("button", { name: "Zoom to fit" }).click();
  const fit = (await activeAppState(page)).zoom;
  await expect(controls.getByText(/^\d+%$/)).toHaveText(`${Math.round(fit * 100)}%`);
  await controls.getByRole("button", { name: /reset to 100%/ }).click();
  expect((await activeAppState(page)).zoom).toBeCloseTo(1, 1);
});

test("built-in Excalidraw zoom buttons are hidden in favor of the shell controls", async ({ page }) => {
  await openScene(page);
  await expect(page.locator(".excalidraw .zoom-button").first()).toBeHidden();
  await expect(page.getByRole("group", { name: "Zoom controls" })).toBeVisible();
});

test("inspector: page properties (grid + background) when nothing is selected", async ({ page }) => {
  await openScene(page);
  await page.getByTitle("Toggle Inspector (⇧⌘I)").click();
  await page.mouse.click(900, 600); // deselect
  const gridToggle = page.getByRole("switch", { name: "Show grid" });
  await expect(gridToggle).toBeVisible();
  await gridToggle.click();
  await expect(gridToggle).toBeChecked(); // debounced commit reaches the store
  expect((await activeAppState(page)).grid).toBe(true);
  await page.getByLabel("Grid size").selectOption("40");
  const size = await page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const mod = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    return mod.paneRegistry.get(`view_${tab}`)!.api.getAppState().gridSize;
  });
  expect(size).toBe(40);
  await gridToggle.click();
  await expect(gridToggle).not.toBeChecked();
  expect((await activeAppState(page)).grid).toBe(false);
});

test("inspector: shape style edits reach the scene", async ({ page }) => {
  await openScene(page);
  await page.getByTitle("Toggle Inspector (⇧⌘I)").click();
  await page.locator(".pane.active").click({ position: { x: 50, y: 50 } }); // focus pane first
  await clickElementCenter(page, "rectangle");
  const fillGroup = page.getByRole("radiogroup", { name: "Fill color" });
  await expect(fillGroup).toBeVisible();
  await fillGroup.getByRole("radio", { name: "Fill #fff0f6" }).click();
  await page.getByRole("radio", { name: "Stroke width M" }).click();
  await page.getByRole("radio", { name: "Opacity 50%" }).click();
  const element = await page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const mod = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const api = mod.paneRegistry.get(`view_${tab}`)!.api;
    return api.getSceneElements().find((e: { type: string }) => e.type === "rectangle");
  });
  expect(element.backgroundColor).toBe("#fff0f6");
  expect(element.strokeWidth).toBe(2);
  expect(element.opacity).toBe(50);
});

test("inspector: connector arrowheads and line style are editable", async ({ page }) => {
  await openScene(page);
  await page.getByTitle("Toggle Inspector (⇧⌘I)").click();
  await page.locator(".pane.active").click({ position: { x: 50, y: 50 } }); // focus pane first
  await page.getByLabel("Search shapes").fill("arrow");
  await page.getByRole("button", { name: "Insert Arrow", exact: true }).click();
  await clickElementCenter(page, "arrow");
  const endGroup = page.getByRole("radiogroup", { name: "End arrowhead" });
  await expect(endGroup).toBeVisible();
  await endGroup.getByRole("radio", { name: "End arrowhead none" }).click();
  await page.getByRole("radio", { name: "Line style dashed" }).click();
  const arrow = await page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const mod = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const api = mod.paneRegistry.get(`view_${tab}`)!.api;
    return api.getSceneElements().find((e: { type: string }) => e.type === "arrow");
  });
  expect(["none", null]).toContain(arrow.endArrowhead);
  expect(arrow.strokeStyle).toBe("dashed");
});

test("toggling panels preserves canvas viewport and selection", async ({ page }) => {
  await openScene(page);
  await page.locator(".pane.active").click({ position: { x: 50, y: 50 } }); // focus pane first
  await clickElementCenter(page, "rectangle");
  const before = await page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const mod = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const api = mod.paneRegistry.get(`view_${tab}`)!.api;
    const state = api.getAppState();
    return { zoom: state.zoom.value, scrollX: state.scrollX, scrollY: state.scrollY, selected: state.selectedElementIds ? Object.keys(state.selectedElementIds).length : 0 };
  });
  await page.getByRole("button", { name: "Toggle Shapes sidebar" }).click();
  await page.getByRole("button", { name: "Toggle Inspector (⇧⌘I)" }).click();
  const during = await page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const mod = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const api = mod.paneRegistry.get(`view_${tab}`)!.api;
    const state = api.getAppState();
    return { zoom: state.zoom.value, scrollX: state.scrollX, scrollY: state.scrollY, selected: state.selectedElementIds ? Object.keys(state.selectedElementIds).length : 0 };
  });
  expect(during.zoom).toBeCloseTo(before.zoom, 3);
  expect(during.scrollX).toBeCloseTo(before.scrollX, 3);
  expect(during.scrollY).toBeCloseTo(before.scrollY, 3);
  expect(during.selected).toBe(before.selected);
});

test("capability awareness: Mermaid hides canvas controls and keeps source-first editing", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate((text) => {
    window.__loupe!.__seedFile("/docs/flow.mmd", text);
    window.__loupe!.openPaths(["/docs/flow.mmd"]);
  }, "graph TD\n A[Client] --> B[Gateway]\n");
  await expect(page.getByLabel("Mermaid source")).toBeVisible();
  await expect(page.getByRole("group", { name: "Zoom controls" })).toHaveCount(0);
  await expect(page.getByRole("switch", { name: "Show grid" })).toHaveCount(0);
});

test("layout holds at 1440x900 and 1920x1080 without clipping the shell", async ({ page }) => {
  for (const [width, height] of [[1440, 900], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    await openScene(page);
    const clipped = await page.evaluate(() => {
      const bar = document.querySelector(".toolbar")!;
      const controls = document.querySelector(".zoom-controls");
      const inspector = document.querySelector(".inspector");
      const ok = (el: Element | null) =>
        !!el && el.getBoundingClientRect().right <= window.innerWidth + 1 && el.getBoundingClientRect().bottom <= window.innerHeight + 1;
      return { bar: ok(bar), controls: controls ? ok(controls) : true, inspector: inspector ? ok(inspector) : true };
    });
    expect(clipped).toEqual({ bar: true, controls: true, inspector: true });
  }
});
