import { expect, test } from "@playwright/test";
import { bootSeeded, drawRect } from "./helpers";

test("secondary view follows edits, stays read-only, and becomes editable when primary closes", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  await page.getByTitle("Split Editor Side by Side (⌘\\)").click();
  await expect(page.locator(".pane:visible")).toHaveCount(2);
  const counts = () => page.evaluate(async () => {
    const path = "/src/lib/paneRegistry.ts";
    const { paneRegistry } = await import(/* @vite-ignore */ path);
    return Array.from(document.querySelectorAll<HTMLElement>(".pane.active")).map((pane) =>
      paneRegistry.get(`view_${pane.dataset.tab}`)?.api.getSceneElements().length,
    );
  });
  await expect.poll(counts).toEqual([1, 1]);
  await expect(page.locator(".pane.active").nth(0)).toHaveAttribute("data-readonly", "false");
  await expect(page.locator(".pane.active").nth(1)).toHaveAttribute("data-readonly", "true");
  await expect(page.locator(".tab").nth(1)).toContainText("Read only");
  await drawRect(page, 0, { x: 250, y: 220 });
  await expect.poll(counts).toEqual([2, 2]);
  await drawRect(page, 1, { x: 250, y: 220 });
  await expect.poll(counts).toEqual([2, 2]);
  await page.locator(".group").nth(0).locator(".tab-close").click();
  await expect(page.locator(".group")).toHaveCount(1);
  await expect(page.locator(".pane.active")).toHaveAttribute("data-readonly", "false");
  await drawRect(page, 0, { x: 250, y: 220 });
  await expect.poll(counts).toEqual([3]);
});

test("tab context menu splits the chosen document instead of the active tab", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw", "/docs/beta.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(2);
  await page.locator(".tab", { hasText: "alpha.excalidraw" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Split Right" }).click();
  await expect(page.locator(".group")).toHaveCount(2);
  await expect(page.locator(".group").nth(1).locator(".tab.active")).toContainText("alpha.excalidraw");
  await expect(page.locator(".pane:visible")).toHaveCount(2);
});
