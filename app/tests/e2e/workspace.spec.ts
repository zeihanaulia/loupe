import { expect, test } from "@playwright/test";
import { bootSeeded, drawRect, readFs } from "./helpers";

test("multi-document workspace: open, split, drag, edit, save, restore", async ({
  page,
}) => {
  // --- offline guarantee (acceptance #10) ---
  const external: string[] = [];
  page.on("request", (req) => {
    const host = new URL(req.url()).hostname;
    if (host !== "127.0.0.1" && host !== "localhost") external.push(req.url());
  });
  page.on("dialog", (d) => void d.accept()); // safety net; nothing dirty at reload

  await bootSeeded(page);

  // --- open two files simultaneously (acceptance #1, #2) ---
  await page.evaluate(() =>
    window.__loupe!.openPaths(["/docs/alpha.excalidraw", "/docs/beta.excalidraw"]),
  );
  await expect(page.locator(".tab")).toHaveCount(2);
  await expect(page.locator(".tab.active")).toContainText("beta.excalidraw");

  // --- opening an already-open file focuses its tab (acceptance #2) ---
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(2); // no duplicate tab
  await expect(page.locator(".tab.active")).toContainText("alpha.excalidraw");

  // --- split editor: side-by-side groups (acceptance #4) ---
  // active tab is alpha → group 2 opens as a SECOND VIEW of alpha
  await page.getByTitle("Split Editor Side by Side (⌘\\)").click();
  await expect(page.locator(".group")).toHaveCount(2);
  await expect(page.locator(".group").nth(1).locator(".tab")).toHaveCount(1);
  await expect(page.locator(".group").nth(0).locator(".pane:visible")).toHaveCount(1);
  await expect(page.locator(".group").nth(1).locator(".pane:visible")).toHaveCount(1);
  const splitState = await page.evaluate(() => window.__loupe!.__state());
  expect(splitState.tabs).toBe(3); // alpha + beta + alpha view

  // --- move beta's tab from group 1 into group 2 via drag (acceptance #5) ---
  // result: group 1 shows alpha, group 2 shows alpha-view + beta side by side
  const betaTab = page.locator(".group").nth(0).locator(".tab", { hasText: "beta.excalidraw" });
  const secondTabbar = page.locator(".tabbar").nth(1);
  const src = (await betaTab.boundingBox())!;
  const dst = (await secondTabbar.boundingBox())!;
  await page.mouse.move(src.x + src.width / 2, src.y + src.height / 2);
  await page.mouse.down();
  await page.mouse.move(dst.x + dst.width / 2, dst.y + dst.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator(".group").nth(0).locator(".tab")).toHaveCount(1); // alpha only
  await expect(page.locator(".group").nth(1).locator(".tab")).toHaveCount(2); // alpha view + beta
  await expect(
    page.locator(".group").nth(1).locator(".tab", { hasText: "beta.excalidraw" }),
  ).toHaveCount(1);
  await expect(page.locator(".group").nth(0).locator(".pane:visible")).toHaveCount(1);
  await expect(page.locator(".group").nth(1).locator(".pane:visible")).toHaveCount(1);

  // --- resize panes (acceptance #5) ---
  const group0 = page.locator(".group").nth(0);
  const before = (await group0.boundingBox())!.width;
  const handle = page.locator(".resize-handle");
  const hb = (await handle.boundingBox())!;
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
  await page.mouse.down();
  await page.mouse.move(hb.x + 140, hb.y + hb.height / 2, { steps: 8 });
  await page.mouse.up();
  const after = (await group0.boundingBox())!.width;
  expect(after).toBeGreaterThan(before + 60);

  // --- edit both documents independently (acceptance #6) ---
  // group index 1 (second group, active): beta
  await drawRect(page, 1, { x: 300, y: 250 });
  // group index 0 (first group): alpha
  await drawRect(page, 0, { x: 250, y: 220 });
  await expect(page.locator(".group").nth(0).locator(".pane:visible")).toHaveCount(1);
  await expect(page.locator(".group").nth(1).locator(".pane:visible")).toHaveCount(1);

  const state = await page.evaluate(() => window.__loupe!.__state());
  const alpha = state.docs.find((d) => d.path === "/docs/alpha.excalidraw")!;
  const beta = state.docs.find((d) => d.path === "/docs/beta.excalidraw")!;
  expect(alpha.elements).toBe(2); // seeded + drawn
  expect(beta.elements).toBe(2);
  expect(alpha.dirty).toBe(true);
  expect(beta.dirty).toBe(true);

  // --- unsaved-change indicator on every tab of a dirty doc ---
  await expect(page.locator(".tab .tab-dirty")).toHaveCount(3);

  // --- save alpha only: documents stay independent (acceptance #7) ---
  await page
    .locator(".group")
    .nth(0)
    .locator(".tab", { hasText: "alpha.excalidraw" })
    .click();
  await page.getByTitle("Save (⌘S)").click();
  await expect
    .poll(async () => {
      const f = await readFs(page, "/docs/alpha.excalidraw");
      return f ? JSON.parse(f).elements.length : -1;
    })
    .toBe(2);
  const savedBeta = (await readFs(page, "/docs/beta.excalidraw"))!;
  expect(JSON.parse(savedBeta).elements).toHaveLength(1); // beta untouched

  // save beta as well so nothing is dirty at reload
  await page
    .locator(".group")
    .nth(1)
    .locator(".tab", { hasText: "beta.excalidraw" })
    .click();
  await page.getByTitle("Save (⌘S)").click();
  await expect
    .poll(async () => {
      const f = await readFs(page, "/docs/beta.excalidraw");
      return f ? JSON.parse(f).elements.length : -1;
    })
    .toBe(2);

  // --- restart restores workspace layout + document content (acceptance #9) ---
  await page.waitForTimeout(500); // workspace persist debounce
  await page.reload();
  await page.waitForFunction(() => !!window.__loupe);
  await expect(page.locator(".group")).toHaveCount(2);
  await expect(page.locator(".tab")).toHaveCount(3);
  await expect(
    page.locator(".group").nth(1).locator(".tab", { hasText: "alpha.excalidraw" }),
  ).toHaveCount(1);
  const restored = await page.evaluate(() => window.__loupe!.__state());
  const restoredAlpha = restored.docs.find((d) => d.path === "/docs/alpha.excalidraw")!;
  const restoredBeta = restored.docs.find((d) => d.path === "/docs/beta.excalidraw")!;
  expect(restoredAlpha.elements).toBe(2);
  expect(restoredBeta.elements).toBe(2);
  expect(restoredAlpha.dirty).toBe(false);
  expect(restoredBeta.dirty).toBe(false);

  // saved files remain upstream-compatible excalidraw JSON
  const onDisk = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(onDisk.type).toBe("excalidraw");
  expect(onDisk.version).toBe(2);
  expect(onDisk.elements).toHaveLength(2);

  // --- offline (acceptance #10) ---
  expect(external).toEqual([]);
});

test("never silently overwrites externally modified files", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);

  // external program replaces the file
  await page.evaluate(() => {
    window.__loupe!.__seedFile(
      "/docs/alpha.excalidraw",
      JSON.stringify({
        type: "excalidraw",
        version: 2,
        elements: [],
        appState: { viewBackgroundColor: "#ffffff" },
        files: {},
      }),
    );
    window.__loupe!.__touchFile("/docs/alpha.excalidraw");
  });

  // save must ask first — via the IN-APP confirm modal (native dialogs are
  // never used for confirmations anymore; they could wedge the close button)
  await page.getByTitle("Save (⌘S)").click();
  const modal = page.locator(".prompt-dialog");
  await expect(modal).toBeVisible();
  await expect(modal).toContainText("modified on disk");
  await modal.getByRole("button", { name: "Cancel" }).click();
  await expect(modal).toHaveCount(0);
  const onDisk = await readFs(page, "/docs/alpha.excalidraw");
  expect(JSON.parse(onDisk!).elements).toHaveLength(0); // untouched
});
