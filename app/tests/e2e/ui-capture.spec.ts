import { expect, test, type Page } from "@playwright/test";
import { bootSeeded } from "./helpers";

declare const process: { env: Record<string, string | undefined> };

/**
 * UI parity capture — writes labeled screenshots for before/after review.
 * Disabled unless UI_CAPTURE_DIR is set, so normal runs stay fast.
 * Visual baselines for regression live in tests/visual/ (visual-editor.spec.ts).
 */
const captureDir = process.env.UI_CAPTURE_DIR;

async function shot(page: Page, name: string) {
  if (!captureDir) return;
  await page.waitForTimeout(250); // settle fonts/layout
  await page.screenshot({ path: `${captureDir}/${name}.png`, fullPage: false });
}

async function openScene(page: Page) {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.getByRole("button", { name: "Insert Rectangle" })).toBeEnabled();
}

async function clickElementCenter(page: Page, selector: string) {
  const point = await page.evaluate(async (type) => {
    const path = "/src/lib/paneRegistry.ts";
    const mod = await import(/* @vite-ignore */ path);
    const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
    const api = mod.paneRegistry.get(`view_${tab}`)!.api;
    const el = api.getSceneElements().find((e: { type: string }) => e.type === type)!;
    const s = api.getAppState();
    return {
      x: (el.x + el.width / 2 + s.scrollX) * s.zoom.value + s.offsetLeft,
      y: (el.y + el.height / 2 + s.scrollY) * s.zoom.value + s.offsetTop,
    };
  }, selector);
  await page.mouse.click(point.x, point.y);
}

test.describe("ui capture", () => {
  test.skip(!captureDir, "UI_CAPTURE_DIR not set");

  test("captures reference states", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. empty workspace
    await bootSeeded(page);
    await shot(page, "01-empty-workspace");

    // 2. default editor: doc open, sidebar + inspector
    await openScene(page);
    await page.getByRole("button", { name: "Inspector", exact: false }).first().click().catch(() => {});
    await shot(page, "02-editor-default");

    // 3. shapes search
    await page.getByLabel("Search shapes").fill("rectangle");
    await shot(page, "03-shapes-search");

    // 4. libraries view
    await page.getByLabel("Search shapes").fill("");
    await page.getByRole("button", { name: "More shapes" }).click();
    await shot(page, "04-libraries");
    await page.getByRole("button", { name: "Back to Shapes" }).click();

    // 5. no-selection inspector is the same as 02; capture explicit state
    await page.mouse.click(900, 650); // click empty canvas area
    await shot(page, "05-inspector-no-selection");

    // 6. shape selected
    await clickElementCenter(page, "rectangle");
    await shot(page, "06-shape-selected");

    // 7. connector selected
    await page.getByLabel("Search shapes").fill("arrow");
    await page.getByRole("button", { name: "Insert Arrow", exact: true }).click();
    await clickElementCenter(page, "arrow");
    await shot(page, "07-connector-selected");

    // 8. multi selection
    await page.keyboard.press("Meta+a");
    await shot(page, "08-multi-select");

    // 9. collapsed panels
    await page.keyboard.press("Escape");
    const shapesToggle = page.getByRole("button", { name: "Toggle Shapes sidebar" });
    await shapesToggle.click();
    await page.getByRole("button", { name: /Inspector/i }).first().click();
    await shot(page, "09-collapsed-panels");
    await shapesToggle.click();

    // 10. mermaid workspace
    await page.evaluate(() => {
      window.__loupe!.__seedFile("/docs/flow.mmd", "graph TD\n A[Client] --> B[Gateway]\n");
      window.__loupe!.openPaths(["/docs/flow.mmd"]);
    });
    await expect(page.getByLabel("Mermaid source")).toBeVisible();
    await shot(page, "10-mermaid");

    // 11/12. dark and light
    await page.emulateMedia({ colorScheme: "dark" });
    await page.reload();
    await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
    await shot(page, "11-dark");
    await page.setViewportSize({ width: 1920, height: 1080 });
    const inspector = page.getByRole("button", { name: "Toggle Inspector (⇧⌘I)" });
    if (await inspector.getAttribute("aria-pressed") !== "true") await inspector.click();
    await page.getByRole("button", { name: "More shapes" }).click();
    await shot(page, "14-libraries-dark-1920x1080");
    await page.getByRole("button", { name: "Back to Shapes" }).click();
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.reload();
    await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
    await shot(page, "12-light");

    // larger viewports (default editor state)
    for (const [w, h] of [[1440, 900], [1920, 1080]] as const) {
      await page.setViewportSize({ width: w, height: h });
      await shot(page, `13-editor-${w}x${h}`);
    }

    // 15. quick connect chooser (explicit shape choice, no auto-connect)
    await page.setViewportSize({ width: 1280, height: 800 });
    await openScene(page);
    const pane = page.locator(".pane.active");
    await page.getByRole("button", { name: "Insert Database" }).dragTo(pane, { targetPosition: { x: 260, y: 340 } });
    await page.getByRole("button", { name: "Insert Server", exact: true }).dragTo(pane, { targetPosition: { x: 640, y: 340 } });
    const paneBox = (await pane.boundingBox())!;
    await page.mouse.click(paneBox.x + 260, paneBox.y + 340);
    await page.getByRole("button", { name: "Connect right" }).click();
    await expect(page.getByRole("dialog", { name: "What comes next" })).toBeVisible();
    await shot(page, "15-quick-connect-chooser");

    // 16. mind map topic keeps its own add-child control (no handle overlap)
    await page.keyboard.press("Escape");
    await openScene(page);
    await pane.click({ button: "right", position: { x: 640, y: 460 } });
    await page.locator(".context-menu").locator('[data-menu-id="mm-new"]').click();
    await expect(page.getByRole("button", { name: "Add child topic" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Connect (top|right|bottom|left)/ })).toHaveCount(0);
    await shot(page, "16-mindmap-topic-controls");
  });
});
