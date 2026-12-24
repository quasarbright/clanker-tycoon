// The camera keeps the whole factory in the room the panels leave (from Mike's Mac, 2026-12-24: the
// Dock sat behind the crew panel while the left of the screen was empty).
import { test, expect } from "./fixtures.mjs";

/** The factory's edges on the screen as it's drawn now, and the panels around it. */
const view = (page) => page.evaluate(() => {
  const w = ct.scene.world, V = w.pose.t.constructor, [a, b] = ct.scene.factory.box(), pts = [];
  for (const x of [a[0], b[0]]) for (const y of [a[1], b[1]]) for (const z of [a[2], b[2]]) pts.push(w.toPx(new V(x, y, z)));
  const s = document.querySelector(".ct-side").getBoundingClientRect(), d = document.querySelector(".ct-dock").getBoundingClientRect();
  return { gliding: !!w.goal, left: Math.min(...pts.map((p) => p.x)), right: Math.max(...pts.map((p) => p.x)), bottom: Math.max(...pts.map((p) => p.y)), side: s.width ? s.left : innerWidth, dock: d.height ? d.top : innerHeight };
});
const clear = (v, at) => {
  expect(v.left, `${at}: left`).toBeGreaterThanOrEqual(0);
  expect(v.right, `${at}: right`).toBeLessThanOrEqual(v.side);
  expect(v.bottom, `${at}: bottom`).toBeLessThanOrEqual(v.dock);
};

test("a staged screen opens with the camera in place: nothing behind the crew panel or the bottom bar, at any size", async ({ page }) => {
  test.setTimeout(120_000);
  for (const id of ["plan-short", "plan-empty", "plan-problem", "crew-day", "you-idle"]) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/index.html?case=${id}`);
    await expect(page.locator(`body[data-case="${id}"]`)).toBeAttached({ timeout: 15000 });
    const first = await view(page);
    expect(first.gliding, id).toBe(false);
    clear(first, id);
    for (const [width, height] of [[1024, 768], [1280, 720], [1600, 700], [1920, 1080]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(700);
      await page.evaluate(() => ct.scene.world.settle());
      clear(await view(page), `${id} at ${width}x${height}`);
    }
  }
});

test("in a real run the camera's glide from the board takes about a second, even when frames are slow", async ({ page }) => {
  await page.addInitScript(() => { window.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 400); }); // 2.5 frames a second
  await page.goto("/");
  await page.evaluate(() => { ct.license("Clank & Sons", "Mike"); ct.goLevel(7); Object.assign(ct.biz, { crew: ["blip", "pip"], money: 300 }); ct.openBoard(); });
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.waitForTimeout(3000); // the glide, once more for the bottom bar's height, and room for a slow machine
  const v = await view(page);
  expect(v.gliding).toBe(false);
  clear(v, "real run");
});
