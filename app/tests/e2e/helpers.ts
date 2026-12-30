import { expect, type Page } from "@playwright/test";

/** Valid .excalidraw fixture with a single rectangle. */
export function excalidrawJson(rectId: string, rectX: number): string {
  return JSON.stringify({
    type: "excalidraw",
    version: 2,
    source: "https://excalidraw.com",
    elements: [
      {
        id: rectId,
        type: "rectangle",
        x: rectX,
        y: 10,
        width: 100,
        height: 50,
        angle: 0,
        strokeColor: "#1e1e1e",
        backgroundColor: "#a5d8ff",
        fillStyle: "solid",
        strokeWidth: 2,
        strokeStyle: "solid",
        roughness: 1,
        opacity: 100,
        groupIds: [],
        frameId: null,
        roundness: { type: 3 },
        seed: 1,
        version: 1,
        versionNonce: 1,
        isDeleted: false,
        boundElements: null,
        updated: 1,
        link: null,
        locked: false,
      },
    ],
    appState: { viewBackgroundColor: "#ffffff", gridSize: null },
    files: {},
  });
}

/** Load the app with a clean slate and seed the fake filesystem. */
export async function bootSeeded(page: Page) {
  await page.goto("/");
  await page.waitForFunction(() => !!window.__loupe);
  await page.evaluate((docs) => {
    for (const [path, contents] of docs) window.__loupe!.__seedFile(path, contents);
    localStorage.removeItem("loupe.workspace"); // clean restore slate
    localStorage.removeItem("loupe.recent");
  }, [
    ["/docs/alpha.excalidraw", excalidrawJson("rect_alpha", 10)],
    ["/docs/beta.excalidraw", excalidrawJson("rect_beta", 99)],
  ]);
}

/** Read a file from the browser fake-FS (localStorage). */
export const readFs = (page: Page, path: string) =>
  page.evaluate((p) => {
    const all = JSON.parse(localStorage.getItem("loupe.fs") ?? "{}");
    return all[p] as string | undefined;
  }, path);

/** Open the top-bar overflow menu and split side-by-side (shell parity). */
export async function splitSideBySide(page: Page) {
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Split Side by Side" }).click();
}

/**
 * Draw a rectangle on a group's pane using Excalidraw's own keyboard
 * shortcut + pointer interaction (real editing pipeline). The first click
 * activates the group (hidden panes don't receive pointer events).
 */
export async function drawRect(
  page: Page,
  groupIndex: number,
  from: { x: number; y: number },
) {
  const group = page.locator(".group").nth(groupIndex);
  await group.locator(".panes").click({ position: { x: from.x, y: from.y } });
  const pane = group.locator(".pane.active");
  await expect(pane).toHaveCount(1);
  await pane.click({ position: { x: from.x, y: from.y } }); // focus the canvas
  await page.keyboard.press("r");
  const box = (await pane.boundingBox())!;
  await page.mouse.move(box.x + from.x, box.y + from.y);
  await page.mouse.down();
  await page.mouse.move(box.x + from.x + 120, box.y + from.y + 80, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(400); // commit debounce
}
