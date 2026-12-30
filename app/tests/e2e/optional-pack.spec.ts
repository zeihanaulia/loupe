import { expect, test } from "@playwright/test";
import { bootSeeded, readFs } from "./helpers";

const url = "https://raw.githubusercontent.com/lucide-icons/lucide/0.468.0/icons/boxes.svg";

test("installs only on request, rejects tampering, and uses the installed pack offline", async ({ page, context }) => {
  let requests = 0;
  let tampered = true;
  await page.route(url, async (route) => {
    requests++;
    if (tampered) await route.fulfill({ status: 200, body: "x".repeat(824), headers: { "access-control-allow-origin": "*" } });
    else await route.fulfill({ status: 200, path: "tests/fixtures/lucide/boxes.svg", contentType: "image/svg+xml", headers: { "access-control-allow-origin": "*" } });
  });
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByText(/Lucide 0.468.0 · ISC · 824 bytes/)).toBeVisible();
  const sampleRow = page.locator(".library-row").filter({ hasText: "Lucide sample" });
  await expect(sampleRow.locator(".library-status")).toHaveText("Not installed");
  await expect(sampleRow.locator(".library-preview img")).toHaveCount(0);
  expect(requests).toBe(0);
  await page.getByRole("button", { name: "Install Lucide sample" }).click();
  await expect(page.getByRole("alert")).toContainText(/integrity/i);
  await expect(page.getByRole("checkbox", { name: "Lucide sample" })).toHaveCount(0);
  tampered = false;
  await page.getByRole("button", { name: "Install Lucide sample" }).click();
  await expect(page.getByRole("checkbox", { name: "Lucide sample" })).toBeChecked();
  await expect(sampleRow.locator(".library-status")).toHaveText("Installed · Available offline");
  await expect(sampleRow.locator(".library-preview img")).toHaveCount(1);
  expect(requests).toBe(2);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await page.getByLabel("Search shapes").fill("boxes");
  await page.getByRole("button", { name: "Insert Boxes" }).click();
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(1);
  expect(requests).toBe(2);
  await context.setOffline(false);
  await page.reload();
  await page.getByLabel("Search shapes").fill("boxes");
  await expect(page.getByRole("button", { name: "Insert Boxes" })).toBeVisible();
  expect(requests).toBe(2);
});

test("installs a verified multi-icon collection atomically and drags a searched icon offline", async ({ page, context }) => {
  let requests = 0;
  let broken = true;
  await page.route("https://raw.githubusercontent.com/lucide-icons/lucide/0.468.0/icons/*.svg", async (route) => {
    requests++;
    const name = new URL(route.request().url()).pathname.split("/").pop()!;
    if (broken && name === "container.svg") {
      await route.fulfill({ status: 200, body: "x".repeat(506), headers: { "access-control-allow-origin": "*" } });
    } else {
      await route.fulfill({ status: 200, path: `tests/fixtures/lucide/${name}`, contentType: "image/svg+xml", headers: { "access-control-allow-origin": "*" } });
    }
  });
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.getByRole("button", { name: "Insert Database" })).toBeEnabled();
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByText(/Lucide 0.468.0 · ISC · 3,558 bytes · 8 icons/)).toBeVisible();
  expect(requests).toBe(0);
  await page.getByRole("button", { name: "Install Lucide infrastructure" }).click();
  await expect(page.getByRole("alert")).toContainText(/integrity/i);
  expect(await page.evaluate(() => localStorage.getItem("loupe.pack.lucide-infrastructure.v1"))).toBeNull();
  broken = false;
  await page.getByRole("button", { name: "Install Lucide infrastructure" }).click();
  await expect(page.getByRole("checkbox", { name: "Lucide infrastructure" })).toBeChecked();
  const infraRow = page.locator(".library-row").filter({ hasText: "Lucide infrastructure" });
  await expect(infraRow.locator(".library-status")).toHaveText("Installed · Available offline");
  await expect(infraRow.locator(".library-preview img")).toHaveCount(2);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await page.getByLabel("Search shapes").fill("workflow");
  const item = page.getByRole("button", { name: "Insert Lucide Workflow" });
  await expect(item).toBeEnabled();
  const pane = page.locator(".pane.active");
  const box = (await pane.boundingBox())!;
  await item.dragTo(pane, { targetPosition: { x: box.width * 0.65, y: box.height * 0.65 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(1);
  const requestsAfterInstall = requests;
  await context.setOffline(false);
  await page.reload();
  await page.getByLabel("Search shapes").fill("workflow");
  await expect(page.getByRole("button", { name: "Insert Lucide Workflow" })).toBeVisible();
  expect(requests).toBe(requestsAfterInstall);
  await page.evaluate(() => {
    const key = "loupe.pack.lucide-infrastructure.v1";
    const stored = JSON.parse(localStorage.getItem(key)!);
    stored[2] = "x".repeat(stored[2].length);
    localStorage.setItem(key, JSON.stringify(stored));
  });
  await page.reload();
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByRole("alert")).toContainText(/could not be verified/i);
  await expect(page.getByRole("button", { name: "Install Lucide infrastructure" })).toBeVisible();
  expect(requests).toBe(requestsAfterInstall);
});

test("rejects an oversized response and does not install corrupted stored data", async ({ page }) => {
  let requests = 0;
  await page.route(url, async (route) => {
    requests++;
    await route.fulfill({ status: 200, body: "x".repeat(825), headers: { "access-control-allow-origin": "*" } });
  });
  await bootSeeded(page);
  await page.getByRole("button", { name: "More shapes" }).click();
  await page.getByRole("button", { name: "Install Lucide sample" }).click();
  await expect(page.getByRole("alert")).toContainText(/exceeds expected size/i);
  expect(await page.evaluate(() => localStorage.getItem("loupe.pack.lucide-sample.v1"))).toBeNull();
  await page.evaluate(() => localStorage.setItem("loupe.pack.lucide-sample.v1", "x".repeat(824)));
  await page.reload();
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByRole("alert")).toContainText(/could not be verified/i);
  await expect(page.getByRole("checkbox", { name: "Lucide sample" })).toHaveCount(0);
  expect(requests).toBe(1);
});

test("installs a verified Devicon technology library explicitly and inserts offline", async ({ page, context }) => {
  let requests = 0;
  let tampered = true;
  const allowed = new Set(["docker", "kubernetes", "postgresql", "nodejs", "python"]);
  await page.route("https://raw.githubusercontent.com/devicons/devicon/v2.18.0/icons/**", async (route) => {
    requests++;
    const parts = new URL(route.request().url()).pathname.split("/");
    const id = parts[parts.length - 2];
    if (!allowed.has(id)) throw new Error(`Unexpected fixture: ${id}`);
    if (tampered && id === "docker") {
      await route.fulfill({ status: 200, body: "x".repeat(4452), headers: { "access-control-allow-origin": "*" } });
    } else {
      await route.fulfill({ status: 200, path: `../docs/asset-research/icons/devicon/${id}-original.svg`,
        contentType: "image/svg+xml", headers: { "access-control-allow-origin": "*" } });
    }
  });
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.getByRole("button", { name: "Insert Database" })).toBeEnabled();
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByText(/Devicon v2.18.0 · MIT · 26,687 bytes · 5 icons/)).toBeVisible();
  await expect(page.locator(".library-row").filter({ hasText: "Devicon technology" }).getByText(/Trademarks belong to their owners/)).toBeVisible();
  expect(requests).toBe(0);
  await page.getByRole("button", { name: "Install Devicon technology" }).click();
  await expect(page.getByRole("alert")).toContainText(/integrity/i);
  expect(await page.evaluate(() => localStorage.getItem("loupe.pack.devicon-technology.v1"))).toBeNull();
  tampered = false;
  await page.getByRole("button", { name: "Install Devicon technology" }).click();
  await expect(page.getByRole("checkbox", { name: "Devicon technology" })).toBeChecked();
  const count = requests;
  await context.setOffline(true);
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await page.getByLabel("Search shapes").fill("docker");
  const icon = page.getByRole("button", { name: "Insert Docker" });
  await expect(icon).toBeEnabled();
  const pane = page.locator(".pane.active");
  const box = (await pane.boundingBox())!;
  await icon.dragTo(pane, { targetPosition: { x: box.width * 0.65, y: box.height * 0.65 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(1);
  expect(requests).toBe(count);
  await context.setOffline(false);
  await page.reload();
  await page.getByLabel("Search shapes").fill("docker");
  await expect(page.getByRole("button", { name: "Insert Docker" })).toBeVisible();
  expect(requests).toBe(count);
  await page.evaluate(() => {
    const key = "loupe.pack.devicon-technology.v1";
    const stored = JSON.parse(localStorage.getItem(key)!);
    stored[2] = "x".repeat(stored[2].length);
    localStorage.setItem(key, JSON.stringify(stored));
  });
  await page.reload();
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByRole("alert")).toContainText(/could not be verified/i);
  await expect(page.getByRole("button", { name: "Install Devicon technology" })).toBeVisible();
  expect(requests).toBe(count);
});

test("installs a separate Devicon operations collection and uses it offline", async ({ page, context }) => {
  let requests = 0;
  let tampered = true;
  const allowed = new Set(["git", "typescript", "nginx", "redis", "grafana", "prometheus"]);
  await page.route("https://raw.githubusercontent.com/devicons/devicon/v2.18.0/icons/**", async (route) => {
    requests++;
    const parts = new URL(route.request().url()).pathname.split("/");
    const id = parts[parts.length - 2];
    if (!allowed.has(id)) throw new Error(`Unexpected fixture: ${id}`);
    if (tampered && id === "grafana") {
      await route.fulfill({ status: 200, body: "x".repeat(4958), headers: { "access-control-allow-origin": "*" } });
    } else {
      await route.fulfill({ status: 200, path: `../docs/asset-research/icons/devicon/${id}-original.svg`,
        contentType: "image/svg+xml", headers: { "access-control-allow-origin": "*" } });
    }
  });
  await bootSeeded(page);
  await page.evaluate(() => window.__loupe!.openPaths(["/docs/alpha.excalidraw"]));
  await expect(page.getByRole("button", { name: "Insert Database" })).toBeEnabled();
  await page.getByRole("button", { name: "More shapes" }).click();
  await expect(page.getByText(/Devicon v2.18.0 · MIT · 10,724 bytes · 6 icons/)).toBeVisible();
  expect(requests).toBe(0);
  await page.getByRole("button", { name: "Install Devicon operations" }).click();
  await expect(page.getByRole("alert")).toContainText(/integrity/i);
  expect(await page.evaluate(() => localStorage.getItem("loupe.pack.devicon-operations.v1"))).toBeNull();
  tampered = false;
  await page.getByRole("button", { name: "Install Devicon operations" }).click();
  await expect(page.getByRole("checkbox", { name: "Devicon operations" })).toBeChecked();
  const count = requests;
  await context.setOffline(true);
  await page.getByRole("button", { name: "Back to Shapes" }).click();
  await page.getByLabel("Search shapes").fill("grafana");
  const icon = page.getByRole("button", { name: "Insert Grafana" });
  await expect(icon).toBeEnabled();
  const pane = page.locator(".pane.active");
  const box = (await pane.boundingBox())!;
  await icon.dragTo(pane, { targetPosition: { x: box.width * 0.65, y: box.height * 0.65 } });
  await expect.poll(() => page.evaluate(() => window.__loupe!.__state().docs[0].elements)).toBe(2);
  await page.getByTitle("Save (⌘S)").click();
  await expect.poll(async () => Object.keys(JSON.parse((await readFs(page, "/docs/alpha.excalidraw"))!).files).length).toBe(1);
  expect(requests).toBe(count);
  await context.setOffline(false);
  await page.reload();
  await page.getByLabel("Search shapes").fill("grafana");
  await expect(page.getByRole("button", { name: "Insert Grafana" })).toBeVisible();
  expect(requests).toBe(count);
});
