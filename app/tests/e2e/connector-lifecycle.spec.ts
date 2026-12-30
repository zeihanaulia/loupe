import { expect, test, type Page } from "@playwright/test";
import { bootSeeded, readFs, splitSideBySide } from "./helpers";

/**
 * Connector lifecycle — the reported "disappearing connector" case.
 *
 * Proves the full chain in Chromium: explicit chooser creation → bidirectional
 * bindings (arrow start/end AND both shapes' boundElements) → save to disk →
 * close/reopen → document switching → undo/redo → split-view sync → save from
 * the second pane. Native WKWebView behavior is NOT covered here; see
 * docs/ui-parity.md for the outstanding native acceptance checklist.
 */
type SceneElement = {
  id: string;
  type: string;
  boundElements?: Array<{ id: string; type: string }> | null;
  startBinding?: { elementId: string } | null;
  endBinding?: { elementId: string } | null;
};

/** Elements of the active pane, or null while its engine is not registered yet. */
async function activePaneElements(page: Page): Promise<SceneElement[] | null> {
  return page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")?.dataset.tab;
    if (!tab) return null;
    const entry = paneRegistry.get(`view_${tab}`);
    return entry ? (entry.api.getSceneElements() as SceneElement[]) : null;
  });
}

function fileElements(contents: string | undefined): SceneElement[] {
  return contents ? (JSON.parse(contents).elements as SceneElement[]) : [];
}

/** Bidirectional binding integrity for an explicit source/target pair. */
function bindingsIntact(
  elements: SceneElement[] | null,
  sourceId: string,
  targetId: string,
): boolean {
  if (!elements) return false;
  const arrow = elements.find((element) => element.type === "arrow");
  if (!arrow?.startBinding || !arrow.endBinding) return false;
  if (arrow.startBinding.elementId !== sourceId) return false;
  if (arrow.endBinding.elementId !== targetId) return false;
  const source = elements.find((element) => element.id === sourceId);
  const target = elements.find((element) => element.id === targetId);
  return (
    !!source?.boundElements?.some((binding) => binding.id === arrow.id) &&
    !!target?.boundElements?.some((binding) => binding.id === arrow.id)
  );
}

async function openScene(page: Page) {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.getByRole("button", { name: "Insert Rectangle" })).toBeEnabled();
}

/** Insert two images and connect them through the explicit chooser. */
async function connectDatabaseToServer(
  page: Page,
): Promise<{ sourceId: string; targetId: string }> {
  const pane = page.locator(".pane.active");
  await page.getByRole("button", { name: "Insert Database" }).dragTo(pane, {
    targetPosition: { x: 250, y: 350 },
  });
  await page.getByRole("button", { name: "Insert Server", exact: true }).dragTo(pane, {
    targetPosition: { x: 600, y: 350 },
  });
  await expect
    .poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements))
    .toBe(3);
  const { sourceId, targetId } = await page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const images = paneRegistry
      .get(`view_${tab}`)!
      .api.getSceneElements()
      .filter((element: { type: string }) => element.type === "image");
    return { sourceId: images[0].id, targetId: images[1].id };
  });
  const box = (await pane.boundingBox())!;
  await page.mouse.click(box.x + 250, box.y + 350);
  await page.getByRole("button", { name: "Connect right" }).click();
  await page
    .getByRole("dialog", { name: "What comes next" })
    .getByRole("button", { name: "Connect to shape" })
    .click();
  await page.mouse.click(box.x + 600, box.y + 350);
  await expect
    .poll(async () => bindingsIntact(await activePaneElements(page), sourceId, targetId))
    .toBe(true);
  return { sourceId, targetId };
}

test("connector bindings survive save, reopen, and document switching", async ({
  page,
}) => {
  await openScene(page);
  const { sourceId, targetId } = await connectDatabaseToServer(page);

  await page.getByTitle("Save (⌘S)").click();
  await expect
    .poll(async () =>
      bindingsIntact(fileElements(await readFs(page, "/docs/alpha.excalidraw")), sourceId, targetId),
    )
    .toBe(true);

  // Close and reopen from disk.
  await page.getByRole("button", { name: "Close alpha.excalidraw" }).click();
  await expect(page.locator(".tab")).toHaveCount(0);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect
    .poll(async () => bindingsIntact(await activePaneElements(page), sourceId, targetId))
    .toBe(true);

  // Switch to another document and back — the connector must still be bound.
  await page.evaluate(() => {
    window.__loupe!.__seedFile("/docs/flow.mmd", "graph TD\n A[Client] --> B[Gateway]\n");
    window.__loupe!.openPaths(["/docs/flow.mmd"]);
  });
  await expect(page.getByLabel("Mermaid source")).toBeVisible();
  await page.getByRole("tab", { name: /alpha\.excalidraw/ }).click();
  await expect
    .poll(async () => bindingsIntact(await activePaneElements(page), sourceId, targetId))
    .toBe(true);
});

test("connector bindings survive undo, redo, save, and reopen", async ({ page }) => {
  await openScene(page);
  const { sourceId, targetId } = await connectDatabaseToServer(page);

  // Undo removes exactly the connector (its own capture entry), redo restores
  // it with both directions of the binding.
  await page.keyboard.press("Meta+z");
  await expect
    .poll(async () => {
      const elements = await activePaneElements(page);
      return {
        count: elements?.length ?? -1,
        arrows: elements?.filter((e) => e.type === "arrow").length ?? -1,
      };
    })
    .toEqual({ count: 3, arrows: 0 });

  await page.keyboard.press("Meta+Shift+z");
  await expect
    .poll(async () => {
      const elements = await activePaneElements(page);
      return {
        count: elements?.length ?? -1,
        intact: bindingsIntact(elements, sourceId, targetId),
      };
    })
    .toEqual({ count: 4, intact: true });

  await page.getByTitle("Save (⌘S)").click();
  await expect
    .poll(async () =>
      bindingsIntact(fileElements(await readFs(page, "/docs/alpha.excalidraw")), sourceId, targetId),
    )
    .toBe(true);

  await page.getByRole("button", { name: "Close alpha.excalidraw" }).click();
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect
    .poll(async () => bindingsIntact(await activePaneElements(page), sourceId, targetId))
    .toBe(true);
});

test("connector bindings survive split-view sync and save from the second pane", async ({
  page,
}) => {
  await openScene(page);
  const { sourceId, targetId } = await connectDatabaseToServer(page);

  await splitSideBySide(page);
  const panes = page.locator(".pane");
  await expect(panes).toHaveCount(2);

  // The mirrored pane receives the scene through the sync path (poll until
  // its engine is registered and the sync has landed).
  await expect
    .poll(() =>
      panes
        .nth(1)
        .evaluate(async (pane) => {
          const path = "/src/lib/paneRegistry.ts";
          const { paneRegistry } = await import(/* @vite-ignore */ path);
          const tab = pane.getAttribute("data-tab");
          if (!tab) return null;
          const entry = paneRegistry.get(`view_${tab}`);
          return entry ? (entry.api.getSceneElements() as SceneElement[]) : null;
        })
        .then((elements) => bindingsIntact(elements, sourceId, targetId)),
    )
    .toBe(true);

  // Activate the mirrored pane and save through it — the file must keep the
  // bidirectional bindings written by the first pane's engine.
  await panes.nth(1).click({ position: { x: 8, y: 60 } });
  await expect(panes.nth(1)).toHaveClass(/active/);
  await page.getByTitle("Save (⌘S)").click();
  await expect
    .poll(async () =>
      bindingsIntact(fileElements(await readFs(page, "/docs/alpha.excalidraw")), sourceId, targetId),
    )
    .toBe(true);
});
