// The gallery (gallery.html): every 3D model, and every staged state of the real game. Mike,
// 2026-12-23: "a gym/gallery where i can see all the visual cases of things. 3D models, and ui
// states and actions".
import { test, expect } from "./fixtures.mjs";

test("every staged screen opens in the real game without an error, and never touches your saves", async ({ page }) => {
  test.setTimeout(360_000);
  const errors = [];
  let at = "";
  page.on("pageerror", (e) => errors.push(`${at}: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${at}: ${m.text()}`); });
  const calls = [];
  page.on("request", (r) => { if (/\/api\/(llm|play)/.test(r.url())) calls.push(`${at}: ${r.url()}`); });
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("mine", "kept"));
  const ids = await page.evaluate(async () => (await import("/src/cases.js")).CASES.map((c) => c.id));
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids.length).toBeGreaterThan(60);
  for (at of ids) {
    await page.goto(`/index.html?case=${at}`);
    await expect(page.locator(`body[data-case="${at}"]`), at).toBeAttached({ timeout: 15000 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight > innerHeight), `${at} scrolls`).toBe(false);
  }
  at = "after";
  await page.goto("/");
  expect(await page.evaluate(() => [localStorage.getItem("mine"), ct.listRuns().length])).toEqual(["kept", 0]);
  expect(calls).toEqual([]);
  expect(errors).toEqual([]);
});

test("the model pages show every robot, skill, trait and machine, and their buttons change the pose", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/gallery.html");
  await expect(page.locator(".g-tile")).toHaveCount(await page.evaluate(async () => (await import("/src/brains.js")).CANDIDATES.length));
  await page.click('[data-page="skills"]');
  for (const name of ["Packing", "Painting", "Assembly", "Repair", "Fast", "Nimble", "Steady"]) await expect(page.locator(".g-tile b", { hasText: name })).toHaveCount(1);
  await page.locator("#states button", { hasText: "Walking" }).click();
  await expect(page.locator("#states .is-on")).toHaveText("Walking");
  await page.click('[data-page="machines"]');
  await page.locator("#states button", { hasText: "Worn out" }).click();
  for (const name of ["Pack", "Paint", "Assembler", "Dock"]) await expect(page.locator(".g-tile b", { hasText: new RegExp(`^${name}$`) })).toHaveCount(1);
  await page.click('[data-page="board-signed"]');
  await expect(page.frameLocator(".g-frame").locator(".ct-signed")).toBeVisible();
  expect(errors).toEqual([]);
});
