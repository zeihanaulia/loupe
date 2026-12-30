import { expect, test, type Page } from "@playwright/test";
import { bootSeeded, readFs } from "./helpers";

/** Raw pixel from the Excalidraw static canvas (pre-CSS-filter). */
function canvasPixel(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>(".excalidraw canvas")!;
    const ctx = c.getContext("2d")!;
    return Array.from(ctx.getImageData(5, 5, 1, 1).data);
  });
}

test("canvas background: palette offers colors beyond black, WYSIWYG, persisted", async ({
  page,
}) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);

  // Inspector exposes the canvas background palette (DESIGN-SYSTEM §6.6,
  // now under the contextual Page section)
  await page.getByTitle("Toggle Inspector (⇧⌘I)").click();
  const inspector = page.getByTestId("inspector");
  await expect(inspector.getByRole("radiogroup", { name: "Canvas background" })).toBeVisible();
  const swatches = page.locator(".canvas-bg-swatch");
  await expect(swatches).toHaveCount(9); // 7 light + 2 non-black darks

  // initial document background is white, shown as-is (no inversion)
  await expect(page.locator(".excalidraw canvas").first()).toBeVisible();
  expect(await canvasPixel(page)).toEqual([255, 255, 255, 255]);

  // pick the cream color → canvas actually becomes cream
  await page.locator('.canvas-bg-swatch[title="#fffce8"]').click();
  await expect.poll(() => canvasPixel(page)).toEqual([255, 252, 232, 255]);

  // pick a NON-black dark color (the user's ask: colors besides black)
  await page.locator('.canvas-bg-swatch[title="#26324a"]').click();
  await expect.poll(() => canvasPixel(page)).toEqual([38, 50, 74, 255]);

  // selection state marks the active swatch + document becomes dirty
  await expect(
    page.locator('.canvas-bg-swatch[title="#26324a"]'),
  ).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".tab .tab-dirty")).toHaveCount(1);

  // the choice survives Save → real .excalidraw content on disk
  await page.getByTitle("Save (⌘S)").click();
  await expect
    .poll(async () => (await readFs(page, "/docs/alpha.excalidraw")) ?? "")
    .toContain("26324a");
});

test("canvas context menu cycles the background palette and can reset it", async ({
  page,
}) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);

  const openBgMenu = async () => {
    const pane = page.locator(".group").nth(0).locator(".pane.active");
    await pane.click({ button: "right", position: { x: 420, y: 320 } });
    return page.locator(".context-menu");
  };

  // menu shows the CURRENT background and a reset action (§6.5)
  let menu = await openBgMenu();
  await expect(menu).toContainText("Canvas Background: #ffffff");
  const resetItem = menu.locator('[data-menu-id="canvas-bg-reset"]');
  await expect(resetItem).toBeDisabled(); // already at the default

  // each click cycles to the next palette color (canvas repaints live)
  const nextItem = menu.locator('[data-menu-id="canvas-bg-next"]');
  await nextItem.click();
  await expect.poll(() => canvasPixel(page)).toEqual([255, 252, 232, 255]); // #fffce8

  menu = await openBgMenu();
  await expect(menu).toContainText("Canvas Background: #fffce8");
  await menu.locator('[data-menu-id="canvas-bg-next"]').click();
  await expect.poll(() => canvasPixel(page)).toEqual([248, 249, 250, 255]); // #f8f9fa

  // reset returns to the document default (white) in one click
  menu = await openBgMenu();
  await menu.locator('[data-menu-id="canvas-bg-reset"]').click();
  await expect.poll(() => canvasPixel(page)).toEqual([255, 255, 255, 255]);

  // and after Save the file holds the reset (default) background
  await page.getByTitle("Save (⌘S)").click();
  await expect
    .poll(async () => (await readFs(page, "/docs/alpha.excalidraw")) ?? "")
    .toContain('"viewBackgroundColor": "#ffffff"');
});

test.describe("system dark", () => {
  test.use({ colorScheme: "dark" });

  test("shell goes dark but canvas is NOT inverted, and appearance is switchable in-app", async ({
    page,
  }) => {
    await bootSeeded(page);
    await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
    await expect(page.locator(".tab")).toHaveCount(1);

    // shell follows the system (dark)
    expect(
      await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
    ).toBe("rgb(28, 28, 30)");
    // no explicit choice yet
    expect(
      await page.evaluate(() => document.documentElement.dataset.theme),
    ).toBeUndefined();

    // THE FIX: Excalidraw's dark-mode canvas inversion must be disabled —
    // canvas shows the document's real (white) background, not black.
    expect(
      await page.evaluate(
        () => getComputedStyle(document.querySelector(".excalidraw canvas")!).filter,
      ),
    ).toBe("none");
    expect(await canvasPixel(page)).toEqual([255, 255, 255, 255]);

    // in-app appearance switch via the canvas context menu (§6.7)
    const pane = page.locator(".group").nth(0).locator(".pane.active");
    await pane.click({ button: "right", position: { x: 420, y: 300 } });
    const menu = page.locator(".context-menu");
    await expect(menu).toContainText("Appearance: System");
    await menu.locator('[data-menu-id="appearance"]').click();

    // explicit Light beats the system dark preference
    expect(
      await page.evaluate(() => document.documentElement.dataset.theme),
    ).toBe("light");
    expect(
      await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
    ).toBe("rgb(255, 255, 255)");

    // cycle again → Dark
    await pane.click({ button: "right", position: { x: 420, y: 300 } });
    await expect(menu).toContainText("Appearance: Light");
    await menu.locator('[data-menu-id="appearance"]').click();
    expect(
      await page.evaluate(() => document.documentElement.dataset.theme),
    ).toBe("dark");

    // preference persists across restart (inline boot script, no flash)
    await page.waitForTimeout(400); // appearance write is synchronous; menu settle
    await page.reload();
    await page.waitForFunction(() => !!window.__loupe);
    expect(
      await page.evaluate(() => document.documentElement.dataset.theme),
    ).toBe("dark");
    expect(
      await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
    ).toBe("rgb(28, 28, 30)");
  });
});
