import { expect, test, type Page } from "@playwright/test";
import { bootSeeded, drawRect, readFs } from "./helpers";

type State = ReturnType<NonNullable<Window["__loupe"]>["__state"]>;

async function getState(page: Page): Promise<State> {
  return page.evaluate(() => window.__loupe!.__state());
}

/** Viewport coordinates of a topic's center (Excalidraw scene→viewport math). */
async function topicPos(page: Page, topicId: string): Promise<{ x: number; y: number }> {
  return page.evaluate((id) => {
    const st = window.__loupe!.__state();
    const doc = st.docs.find((d) => d.mindmap)!;
    const rect = doc.mindmap!.rects.find((r) => r.topicId === id)!;
    const view = st.view!;
    const pane = document
      .querySelector(".pane.active")!
      .getBoundingClientRect();
    return {
      x: pane.x + (rect.x + view.scrollX) * view.zoom + (rect.width * view.zoom) / 2,
      y: pane.y + (rect.y + view.scrollY) * view.zoom + (rect.height * view.zoom) / 2,
    };
  }, topicId);
}

function rootRect(state: State) {
  const doc = state.docs.find((d) => d.mindmap)!;
  return doc.mindmap!.rects.find((r) => r.parentId === null)!;
}

function childRects(state: State) {
  const doc = state.docs.find((d) => d.mindmap)!;
  const root = rootRect(state);
  return doc.mindmap!.rects.filter((r) => r.parentId === root.topicId);
}

test("mind map lifecycle: create, structure, edit, layout, collapse, export, undo, persist", async ({
  page,
}) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);

  // seed an outline file for the import step
  await page.evaluate(() => {
    window.__loupe!.__seedFile(
      "/docs/outline.md",
      "# Roadmap\n## Phase A\n## Phase B\n",
    );
  });

  // plain shapes coexist with the mind map (acceptance: coexistence)
  await drawRect(page, 0, { x: 300, y: 250 });

  const pane = page.locator(".pane.active");

  // --- create a mind map from the canvas context menu ---
  await pane.click({ button: "right", position: { x: 640, y: 460 } });
  let menu = page.locator(".context-menu");
  await expect(menu).toContainText("New Mind Map");
  await menu.locator('[data-menu-id="mm-new"]').click();
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(1);

  let state = await getState(page);
  expect(state.docs[0].plainRects).toBe(2); // fixture rect + drawn rect
  const root = rootRect(state);

  // --- Tab creates a child, Enter creates a sibling (keyboard-first) ---
  let pos = await topicPos(page, root.topicId);
  await page.mouse.click(pos.x, pos.y);
  await page.keyboard.press("Tab");
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(2);
  await page.keyboard.press("Enter");
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(3);

  state = await getState(page);
  expect(state.docs[0].mindmap!.connectors).toBe(2);

  // --- undo removes the whole structural operation (single history entry) ---
  await page.keyboard.press("Meta+z");
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(2);

  // --- double-click edits the root label inline ---
  state = await getState(page);
  const root2 = rootRect(state);
  pos = await topicPos(page, root2.topicId);
  await page.mouse.dblclick(pos.x, pos.y);
  const textarea = page.locator(".excalidraw textarea").first();
  await textarea.waitFor({ state: "visible" });
  await textarea.fill("Roadmap");
  await page.keyboard.press("Escape");
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.labels ?? [])
    .toContain("Roadmap");

  // --- Inspector shows the Mind map section ---
  await page.getByTitle("Toggle Inspector (⇧⌘I)").click();
  const section = page.getByTestId("mindmap-section");
  await expect(section).toContainText("Direction");
  await expect(section).toContainText("Right");
  await page.getByTitle("Toggle Inspector (⇧⌘I)").click();

  // --- direction cycle via the topic context menu (right → left) ---
  state = await getState(page);
  const root3 = rootRect(state);
  pos = await topicPos(page, root3.topicId);
  await page.mouse.click(pos.x, pos.y); // ensure selection
  await pane.click({ button: "right", position: { x: 640, y: 460 } });
  menu = page.locator(".context-menu");
  await expect(menu).toContainText("Direction: Right");
  await menu.locator('[data-menu-id="mm-direction"]').click();
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.direction)
    .toBe("left");
  // left layout: children sit LEFT of the root
  state = await getState(page);
  const rootL = rootRect(state);
  for (const c of childRects(state)) {
    expect(c.x + c.width).toBeLessThanOrEqual(rootL.x + 1);
  }

  // --- collapse and expand the root branch ---
  pos = await topicPos(page, rootL.topicId);
  await pane.click({ button: "right", position: { x: 640, y: 460 } });
  menu = page.locator(".context-menu");
  await expect(menu).toContainText("Collapse Branch");
  await menu.locator('[data-menu-id="mm-collapse"]').click();
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(1);
  // metadata stash survives in customData (nothing lost)
  state = await getState(page);
  expect(state.docs[0].mindmap!.labels).toContain("Roadmap");

  pos = await topicPos(page, rootL.topicId);
  await pane.click({ button: "right", position: { x: 640, y: 460 } });
  menu = page.locator(".context-menu");
  await expect(menu).toContainText("Expand Branch");
  await menu.locator('[data-menu-id="mm-collapse"]').click();
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(2); // undo earlier left root + one child

  // --- topic icon through the in-app prompt dialog (§6.9) ---
  await pane.click({ button: "right", position: { x: 640, y: 460 } });
  menu = page.locator(".context-menu");
  await menu.locator('[data-menu-id="mm-icon"]').click();
  const dialog = page.locator(".prompt-dialog");
  await expect(dialog).toBeVisible();
  await dialog.locator(".prompt-input").fill("🎯");
  await dialog.getByRole("button", { name: "OK" }).click();
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.labels ?? [])
    .toContain("🎯 Roadmap");

  // --- export the outline as Markdown ---
  await pane.click({ button: "right", position: { x: 640, y: 460 } });
  menu = page.locator(".context-menu");
  await expect(menu).toContainText("Export Outline (Markdown)");
  await menu.locator('[data-menu-id="mm-export-md"]').click();
  await expect
    .poll(async () => (await readFs(page, "/downloads/mind-map.md")) ?? "")
    .toContain("Roadmap");

  // --- import a Markdown outline into the selected branch ---
  await page.evaluate(() =>
    window.__loupe!.__queueOpenDialog(["/docs/outline.md"]),
  );
  await pane.click({ button: "right", position: { x: 640, y: 460 } });
  menu = page.locator(".context-menu");
  await menu.locator('[data-menu-id="mm-import-md"]').click();
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(5); // 2 existing + outline root + 2 children
  state = await getState(page);
  expect(state.docs[0].mindmap!.labels.join("|")).toContain("Phase A");
  expect(state.docs[0].mindmap!.labels.join("|")).toContain("Phase B");

  // --- save and verify full persistence (customData round-trip) ---
  await page.getByTitle("Save (⌘S)").click();
  await expect
    .poll(async () => (await getState(page)).docs[0].dirty)
    .toBe(false);

  const saved = (await readFs(page, "/docs/alpha.excalidraw"))!;
  expect(saved).toContain("mindmap"); // metadata serialized
  expect(saved).toContain("Phase A");

  await page.reload();
  await page.waitForFunction(() => !!window.__loupe);
  await expect
    .poll(async () => (await getState(page)).docs[0]?.mindmap?.topics ?? 0)
    .toBe(5);
  state = await getState(page);
  expect(state.docs[0].mindmap!.labels.join("|")).toContain("🎯 Roadmap");
  expect(state.docs[0].mindmap!.labels.join("|")).toContain("Phase B");
  expect(state.docs[0].plainRects).toBe(2); // normal shapes survived too
  expect(state.docs[0].mindmap!.connectors).toBeGreaterThan(0);
  expect(state.docs[0].mindmap!.direction).toBe("left");
});

test("branch drag reparents onto another topic and snaps back on empty canvas", async ({
  page,
}) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);

  await page.evaluate(() => window.__loupe!.openPaths([])); // no-op keeps linter calm
  const pane = page.locator(".pane.active");
  await pane.click({ button: "right", position: { x: 640, y: 460 } });
  await page.locator(".context-menu").locator('[data-menu-id="mm-new"]').click();
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(1);

  // build root → a, root → b
  let state = await getState(page);
  let root = rootRect(state);
  let pos = await topicPos(page, root.topicId);
  await page.mouse.click(pos.x, pos.y);
  await page.keyboard.press("Tab"); // child a
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(2);
  await page.keyboard.press("Enter"); // sibling b
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(3);

  state = await getState(page);
  const aRect = childRects(state)[0];
  const bRect = childRects(state)[1];

  // drag b onto a → b becomes a's child
  const from = await topicPos(page, bRect.topicId);
  const to = await topicPos(page, aRect.topicId);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
  await page.mouse.up();

  await expect
    .poll(async () => {
      const s = await getState(page);
      const rects = s.docs[0].mindmap!.rects;
      const b = rects.find((r) => r.topicId === bRect.topicId)!;
      return b.parentId;
    })
    .toBe(aRect.topicId);

  // drag a (now with child b) onto empty canvas → snap back, no reparent
  state = await getState(page);
  const aNow = state.docs[0].mindmap!.rects.find(
    (r) => r.topicId === aRect.topicId,
  )!;
  const from2 = await topicPos(page, aNow.topicId);
  await page.mouse.move(from2.x, from2.y);
  await page.mouse.down();
  await page.mouse.move(from2.x + 200, from2.y + 180, { steps: 12 });
  await page.mouse.up();

  await expect
    .poll(async () => {
      const s = await getState(page);
      const a = s.docs[0].mindmap!.rects.find(
        (r) => r.topicId === aRect.topicId,
      )!;
      const rootR = rootRect(s);
      // snapped back: a is again a direct child of the root
      return a.parentId === rootR.topicId;
    })
    .toBe(true);
});

test("topic + button adds a child and the connector is drawn between the boxes", async ({
  page,
}) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);

  const pane = page.locator(".pane.active");
  await pane.click({ button: "right", position: { x: 640, y: 460 } });
  await page.locator(".context-menu").locator('[data-menu-id="mm-new"]').click();
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(1);

  // REGRESSION: creating a map must never open Excalidraw's main menu
  // (the old selection-via-updateScene path did exactly that)
  await expect(page.locator(".App-menu__left")).toBeHidden();

  // root is selected on creation → the + button shows without right-click
  const plus = page.locator(".mindmap-add");
  await expect(plus).toBeVisible();
  const rootPos = await topicPos(page, rootRect((await getState(page))).topicId);
  const bb = (await plus.boundingBox())!;
  expect(bb.x).toBeGreaterThan(rootPos.x); // right of the root's center

  // click it → child created (no context menu involved)
  await plus.click();
  await expect
    .poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0)
    .toBe(2);
  // the button follows the new selection
  await expect(plus).toBeVisible();
  await expect(page.locator(".App-menu__left")).toBeHidden();

  // REGRESSION (the "no lines" bug): the connector must span BETWEEN the
  // root and the child in scene coordinates, not sit near (0,0).
  const state = await getState(page);
  const mm = state.docs[0].mindmap!;
  const root = mm.rects.find((r) => r.parentId === null)!;
  const child = mm.rects.find((r) => r.parentId === root.topicId)!;
  expect(mm.arrows).toHaveLength(1);
  const arrow = mm.arrows[0];
  expect(arrow.x).toBeGreaterThanOrEqual(root.x + root.width - 2);
  expect(arrow.x).toBeLessThanOrEqual(child.x + child.width);
  // vertically anchored to the root's center
  expect(Math.abs(arrow.y - (root.y + root.height / 2))).toBeLessThan(2);

  // visual proof: the line is on screen between the boxes (wait for paint)
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/mindmap-connector-visible.png" });
});

test("selected mind-map topics keep their add button without quick-connect overlap", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  const pane = page.locator(".pane.active");
  await pane.click({ button: "right", position: { x: 640, y: 460 } });
  await page.locator(".context-menu").locator('[data-menu-id="mm-new"]').click();
  await expect.poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0).toBe(1);
  const root = rootRect(await getState(page));
  const point = await topicPos(page, root.topicId);
  await page.mouse.click(point.x, point.y);
  await expect(page.getByRole("button", { name: /Connect (top|right|bottom|left)/ })).toHaveCount(0);
  const plus = page.getByRole("button", { name: "Add child topic" });
  await expect(plus).toBeVisible();
  await plus.click();
  await expect.poll(async () => (await getState(page)).docs[0].mindmap?.topics ?? 0).toBe(2);
});
