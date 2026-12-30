import { expect, test } from "@playwright/test";
import { bootSeeded } from "./helpers";

test("modifier-wheel zoom affects only the targeted split pane", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  await page.getByTitle("Split Editor Side by Side (⌘\\)").click();
  const groups = page.locator(".group");
  await expect(groups).toHaveCount(2);
  const left = groups.nth(0).locator(".pane.active");
  const right = groups.nth(1).locator(".pane.active");
  await expect(left).toBeVisible();
  await expect(right).toBeVisible();
  await left.click({ position: { x: 200, y: 200 } });
  const initialLeft = await page.evaluate(() => window.__loupe!.__state().view!.zoom);
  await right.click({ position: { x: 200, y: 200 } });
  await expect(groups.nth(1)).not.toHaveClass(/group-inactive/);
  const initialRight = await page.evaluate(() => window.__loupe!.__state().view!.zoom);
  await left.click({ position: { x: 200, y: 200 } });
  await page.keyboard.down("Meta");
  await page.mouse.wheel(0, -300);
  await page.keyboard.up("Meta");
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().view!.zoom)).toBeGreaterThan(initialLeft);
  await right.click({ position: { x: 200, y: 200 } });
  await expect(groups.nth(1)).not.toHaveClass(/group-inactive/);
  expect(await page.evaluate(() => window.__loupe!.__state().view!.zoom)).toBe(initialRight);
});

test("trackpad pinch affects only the targeted split pane", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  await page.getByTitle("Split Editor Side by Side (⌘\\)").click();
  const left = page.locator(".group").nth(0).locator(".pane.active");
  const right = page.locator(".group").nth(1).locator(".pane.active");
  await expect(left).toBeVisible();
  await expect(right).toBeVisible();
  await right.click({ position: { x: 200, y: 200 } });
  const beforeRight = await page.evaluate(() => window.__loupe!.__state().view!.zoom);
  await left.click({ position: { x: 200, y: 200 } });
  const beforeLeft = await page.evaluate(() => window.__loupe!.__state().view!.zoom);
  await left.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    for (const [type, scale] of [["gesturestart", 1], ["gesturechange", 1.5], ["gestureend", 1.5]] as const) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.assign(event, { scale, clientX: rect.left + 200, clientY: rect.top + 200 });
      element.dispatchEvent(event);
    }
  });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().view!.zoom)).toBeGreaterThan(beforeLeft);
  await right.click({ position: { x: 200, y: 200 } });
  expect(await page.evaluate(() => window.__loupe!.__state().view!.zoom)).toBe(beforeRight);
});
