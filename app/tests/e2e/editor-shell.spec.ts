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

  // Rename through the editable title writes a same-format sibling file
  // (Save As semantics: the original file stays on disk).
  const title = page.getByRole("textbox", { name: "Document title" });
  await expect(title).toHaveValue("alpha.excalidraw");
  await title.fill("renamed.excalidraw");
  await title.press("Enter");
  await expect.poll(() => readFs(page, "/docs/renamed.excalidraw")).not.toBeNull();
  await expect.poll(async () => (await readFs(page, "/docs/renamed.excalidraw")) ?? "").toContain("rect_alpha");
  await expect(title).toHaveValue("renamed.excalidraw");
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
