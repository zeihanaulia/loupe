import { expect, test } from "@playwright/test";
import { bootSeeded, readFs } from "./helpers";

test("imports a sanitized SVG into the document and embeds it on save", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  await page.evaluate(() => {
    window.__loupe!.__seedFile(
      "/docs/icon.svg",
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#123456"/></svg>`,
    );
    window.__loupe!.__queueOpenDialog(["/docs/icon.svg"]);
  });
  await page.getByRole("button", { name: "Import SVG" }).click();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => {
    const value = await readFs(page, "/docs/alpha.excalidraw");
    return value ? Object.keys(JSON.parse(value).files ?? {}).length : 0;
  }).toBe(1);
  const stored = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(Object.values(stored.files)[0]).toMatchObject({ mimeType: "image/svg+xml" });
});

test("rejects unsafe SVG without changing the document", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  await page.evaluate(() => {
    window.__loupe!.__seedFile(
      "/docs/unsafe.svg",
      `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`,
    );
    window.__loupe!.__queueOpenDialog(["/docs/unsafe.svg"]);
  });
  await page.getByRole("button", { name: "Import SVG" }).click();
  await expect(page.getByText(/SVG import failed/)).toBeVisible();
  expect(await page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(1);
});

test("inserts a built-in offline symbol and embeds it in the saved document", async ({ page }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  await page.getByRole("button", { name: "Insert Database" }).click();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => {
    const value = await readFs(page, "/docs/alpha.excalidraw");
    return value ? Object.keys(JSON.parse(value).files ?? {}).length : 0;
  }).toBe(1);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  expect(Object.values(saved.files)[0]).toMatchObject({ mimeType: "image/svg+xml" });
});

test("filters the local catalog and inserts an embedded symbol while offline", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  await context.setOffline(true);
  const externalRequests: string[] = [];
  page.on("request", (request) => {
    if (!new URL(request.url()).host.startsWith("localhost:") &&
        !new URL(request.url()).host.startsWith("127.0.0.1:")) externalRequests.push(request.url());
  });
  await page.getByLabel("Search shapes").fill("SERVER");
  await page.getByRole("button", { name: "Insert Server" }).click();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => {
    const value = await readFs(page, "/docs/alpha.excalidraw");
    return value ? Object.keys(JSON.parse(value).files ?? {}).length : 0;
  }).toBe(1);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  const file = Object.values(saved.files)[0] as { dataURL: string; mimeType: string };
  expect(file.mimeType).toBe("image/svg+xml");
  expect(file.dataURL).toMatch(/^data:image\/svg\+xml;base64,/);
  expect(externalRequests).toEqual([]);
  await page.getByLabel("Search shapes").fill("no such symbol");
  await expect(page.getByText("No matching shapes.")).toBeVisible();
  await page.getByLabel("Search shapes").fill("");
  await expect(page.getByRole("button", { name: "Insert Rectangle" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Insert Database" })).toBeEnabled();
});

test("inserts and embeds the offline message queue symbol", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  await context.setOffline(true);
  await page.getByLabel("Search shapes").fill("message broker");
  await page.getByRole("button", { name: "Insert Message queue" }).click();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => {
    const contents = await readFs(page, "/docs/alpha.excalidraw");
    return contents ? Object.keys(JSON.parse(contents).files ?? {}).length : 0;
  }).toBe(1);
  const saved = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  const image = saved.elements.find((element: { type: string }) => element.type === "image");
  expect(image).toBeTruthy();
  expect(saved.files[image.fileId].dataURL).toMatch(/^data:image\/svg\+xml;base64,/);
});

test("finds a symbol by technology keyword and reopens its embedded image", async ({ page, context }) => {
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  await context.setOffline(true);
  await page.getByLabel("Search shapes").fill("  SQL  ");
  await page.getByRole("button", { name: "Insert Database" }).click();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => {
    const contents = await readFs(page, "/docs/alpha.excalidraw");
    return contents ? Object.keys(JSON.parse(contents).files ?? {}).length : 0;
  }).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].dirty)).toBe(false);
  const before = JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!);
  const image = before.elements.find((element: { type: string }) => element.type === "image");
  expect(image).toBeTruthy();
  expect(before.files[image.fileId].dataURL).toMatch(/^data:image\/svg\+xml;base64,/);
  await page.getByRole("button", { name: "Close alpha.excalidraw" }).click();
  await expect(page.locator(".tab")).toHaveCount(0);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Insert Database" })).toBeEnabled();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await expect.poll(() => page.evaluate((id) =>
    window.__loupe!.__state().viewFiles[id]?.dataURL, image.fileId,
  )).toBe(before.files[image.fileId].dataURL);
});
