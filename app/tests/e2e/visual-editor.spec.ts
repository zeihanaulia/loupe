import { expect, test } from "@playwright/test";
import { bootSeeded } from "./helpers";

/**
 * Visual regression for stable editor states (shell parity). Baselines were
 * generated on this machine at 1280x800; regenerate deliberately with
 * `npx playwright test visual-editor.spec.ts --update-snapshots` after an
 * intentional design change — never to hide an accidental regression.
 */
test.describe("visual editor states", () => {
  async function openScene(page: import("@playwright/test").Page) {
    await bootSeeded(page);
    await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
    await expect(page.getByRole("button", { name: "Insert Rectangle" })).toBeEnabled();
  }

  async function settle(page: import("@playwright/test").Page) {
    await page.waitForTimeout(300);
  }

  test("default editor state", async ({ page }) => {
    await openScene(page);
    await settle(page);
    await expect(page).toHaveScreenshot("editor-default.png", { maxDiffPixelRatio: 0.02 });
  });

  test("shape selected", async ({ page }) => {
    await openScene(page);
    await page.evaluate(async () => {
      const path = "/src/lib/paneRegistry.ts";
      const mod = await import(/* @vite-ignore */ path);
      const tab = document.querySelector<HTMLElement>(".pane.active")!.dataset.tab!;
      const api = mod.paneRegistry.get(`view_${tab}`)!.api;
      const el = api.getSceneElements().find((e: { type: string }) => e.type === "rectangle")!;
      const s = api.getAppState();
      return { x: (el.x + el.width / 2 + s.scrollX) * s.zoom.value + s.offsetLeft,
        y: (el.y + el.height / 2 + s.scrollY) * s.zoom.value + s.offsetTop };
    }).then(async (point) => {
      await page.mouse.click(point.x, point.y);
    });
    await settle(page);
    await expect(page).toHaveScreenshot("shape-selected.png", { maxDiffPixelRatio: 0.02 });
  });

  test("mermaid workspace", async ({ page }) => {
    await bootSeeded(page);
    await page.evaluate((text) => {
      window.__loupe!.__seedFile("/docs/flow.mmd", text);
      window.__loupe!.openPaths(["/docs/flow.mmd"]);
    }, "graph TD\n A[Client] --> B[Gateway]\n");
    await expect(page.getByLabel("Mermaid source")).toBeVisible();
    await settle(page);
    await expect(page).toHaveScreenshot("mermaid.png", { maxDiffPixelRatio: 0.02 });
  });

  test("dark editor state", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await openScene(page);
    await settle(page);
    await expect(page).toHaveScreenshot("editor-dark.png", { maxDiffPixelRatio: 0.02 });
  });
});
