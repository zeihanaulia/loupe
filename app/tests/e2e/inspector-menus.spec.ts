import { expect, test } from "@playwright/test";
import { bootSeeded, drawRect, readFs } from "./helpers";

test("inspector shows document + selection info and toggles", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);

  // hidden by default
  await expect(page.getByTestId("inspector")).toHaveCount(0);

  // toggle from the toolbar (DESIGN-SYSTEM §6.6)
  await page.getByTitle("Toggle Inspector (⇧⌘I)").click();
  const inspector = page.getByTestId("inspector");
  await expect(inspector).toBeVisible();

  // document section reflects the open document — and a freshly opened
  // document must NOT be dirty (regression: appState field mismatch)
  await expect(inspector).toContainText("alpha.excalidraw");
  await expect(inspector).toContainText("/docs/alpha.excalidraw");
  await expect(inspector).toContainText("Elements1");
  // wait past the change-commit debounce: a clean document must STAY clean
  await page.waitForTimeout(600);
  await expect(inspector).toContainText("Saved");
  await expect(inspector).toContainText("Nothing selected");

  // draw a rectangle → it is auto-selected → selection section updates
  await drawRect(page, 0, { x: 300, y: 250 });
  await expect(inspector).toContainText("Elements2");
  await expect(inspector).toContainText("Unsaved changes");
  await expect(inspector).toContainText("1 × rectangle");
  // stroke is a functional palette in the shell-parity inspector
  const strokeGroup = inspector.getByRole("radiogroup", { name: "Stroke color" });
  await expect(strokeGroup).toBeVisible();
  await expect(strokeGroup.locator('.canvas-bg-swatch[title="#1e1e1e"]')).toHaveAttribute("aria-checked", "true");

  // toggle off with the toolbar again
  await page.getByTitle("Toggle Inspector (⇧⌘I)").click();
  await expect(page.getByTestId("inspector")).toHaveCount(0);

  // toggle back on with the keyboard shortcut
  await page.locator(".group").nth(0).locator(".pane.active").click({ position: { x: 50, y: 50 } });
  await page.keyboard.press("Meta+Shift+i");
  await expect(page.getByTestId("inspector")).toBeVisible();
});

test("tab contextual menu: Close and Close Others", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() =>
    window.__loupe!.openPaths(["/docs/alpha.excalidraw", "/docs/beta.excalidraw"]),
  );
  await expect(page.locator(".tab")).toHaveCount(2);

  // right-click the beta tab
  const betaTab = page.locator(".tab", { hasText: "beta.excalidraw" });
  await betaTab.click({ button: "right" });
  const menu = page.locator(".context-menu");
  await expect(menu).toBeVisible();
  await expect(menu).toContainText("Close");
  await expect(menu).toContainText("Close Others");
  await expect(menu).toContainText("Reveal in Finder");

  // "Close" removes exactly that tab
  await menu.locator('[data-menu-id="close"]').click();
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(page.locator(".tab")).toContainText("alpha.excalidraw");
  await expect(menu).toHaveCount(0); // menu closed after action

  // reopen beta, then Close Others keeps only the clicked tab
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/beta.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(2);
  const alphaTab = page.locator(".tab", { hasText: "alpha.excalidraw" });
  await alphaTab.click({ button: "right" });
  await page.locator('[data-menu-id="close-others"]').click();
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(page.locator(".tab")).toContainText("alpha.excalidraw");

  // Escape dismisses a menu without acting
  await alphaTab.click({ button: "right" });
  await expect(page.locator(".context-menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".context-menu")).toHaveCount(0);
  await expect(page.locator(".tab")).toHaveCount(1);
});

test("canvas contextual menu exports PNG and SVG", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);

  // right-click the canvas → app document menu (Excalidraw's own menu is suppressed)
  const pane = page.locator(".group").nth(0).locator(".pane.active");
  await pane.click({ position: { x: 40, y: 40 } });
  await pane.click({ button: "right", position: { x: 320, y: 260 } });
  const menu = page.locator(".context-menu");
  await expect(menu).toBeVisible();
  await expect(menu).toContainText("Save");
  await expect(menu).toContainText("Export PNG…");
  await expect(menu).toContainText("Export SVG…");
  await expect(menu).toContainText("Toggle Inspector");

  // export SVG through the menu → lands in the fake FS as real SVG markup
  await menu.locator('[data-menu-id="export-svg"]').click();
  await expect
    .poll(async () => {
      const svg = await readFs(page, "/downloads/alpha.svg");
      if (!svg?.startsWith("base64:")) return "";
      const bytes = atob(svg.slice("base64:".length));
      return bytes.slice(0, 4096);
    })
    .toContain("<svg");

  // export PNG through the top-bar overflow → valid PNG signature bytes
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Export PNG" }).click();
  await expect
    .poll(async () => {
      const png = await readFs(page, "/downloads/alpha.png");
      if (!png?.startsWith("base64:")) return "";
      const bytes = atob(png.slice("base64:".length)).slice(0, 8);
      return Array.from(bytes, (c) => c.charCodeAt(0))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join(" ");
    })
    .toBe("89 50 4e 47 0d 0a 1a 0a");

  // export did not mutate the document
  const state = await page.evaluate(() => window.__loupe!.__state());
  expect(state.docs[0].path).toBe("/docs/alpha.excalidraw");
  expect(state.docs[0].elements).toBe(1); // seeded rect
});
