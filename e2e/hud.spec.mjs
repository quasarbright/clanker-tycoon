// The shift header and the quick actions you get by hand (Mike, 2026-11-19: "not enough margin",
// and on the green level blue was the first paint suggestion).
import { test, expect } from "./fixtures.mjs";

test("the shift header has room: funds clear of the contracts row, nothing scrolls", async ({ page }) => {
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
    await page.setViewportSize(size);
    await page.goto("/");
    await page.evaluate(() => ct.license("Clank & Sons", "Mike"));
    await page.evaluate(() => ct.goLevel(7));
    const [small] = await page.locator("[data-contract]").evaluateAll((els) => els.map((e) => e.dataset.contract));
    await page.click(`[data-contract="${small}"]`);
    await page.click("#boardGo");
    await page.evaluate(() => document.fonts.ready);
    const m = await page.evaluate(() => {
      const box = (e) => e.getBoundingClientRect();
      const row = [...document.querySelectorAll(".ct-top-btns > *, .ct-order-row > *, .ct-top > .ct-pill:not([hidden])")].map(box).filter((r) => r.width).sort((p, q) => p.left - q.left);
      return { heights: new Set(row.map((r) => Math.round(r.height))).size, top: Math.min(...row.map((r) => r.top)),
        gap: Math.min(...row.slice(1).map((r, i) => r.left - row[i].right)), side: (box(document.querySelector(".ct-side")).left || innerWidth) - row.at(-1).right,
        scrolls: document.documentElement.scrollHeight > innerHeight };
    });
    expect(m.heights, `${size.width}: everything in the bar is one height`).toBe(1);
    expect(m.top, `${size.width}: space above`).toBeGreaterThanOrEqual(10);
    expect(m.gap, `${size.width}: space between`).toBeGreaterThanOrEqual(6);
    expect(m.side, `${size.width}: clear of the crew panel`).toBeGreaterThanOrEqual(10);
    expect(m.scrolls).toBe(false);
  }
});

test("painting by hand offers only the colors the order still needs", async ({ page }) => {
  await page.goto("/");
  // Level 5 wants green and red: no blue, the red widget's own color never.
  await page.evaluate(() => ct.goLevel(5));
  expect(await page.evaluate(() => ct.paintChoices("red"))).toEqual(["green"]);
  // Level 4 wants blue.
  await page.goto("/");
  await page.evaluate(() => ct.goLevel(4));
  expect(await page.evaluate(() => ct.paintChoices("red"))).toEqual(["blue"]);
  // Nothing painted left to ship: every other color, so you can still paint.
  await page.evaluate(() => { for (const l of ct.game.order) l.done = l.count; });
  expect(await page.evaluate(() => ct.paintChoices("red"))).toEqual(["blue", "green"]);
});

test("everything at a station sits on it, each in its own spot, empty, half full or full (Mike: \"the Assembler is a grid\")", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => ct.license("Clank & Sons", "Mike"));
  await page.evaluate(() => ct.goLevel(7));
  await page.evaluate(() => { ct.biz.money = 900; ct.buy("assembler"); ct.buy("bigpack"); ct.buy("bigbins"); ct.renderBoard(); });
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.evaluate(() => { ct.begin(); ct.scene.world.settle(); });
  const kinds = { box: ["box", "box", "box", "box", "box", "box"], mixed: ["box", "crate"], crate: ["crate", "crate", "crate", "crate", "crate", "crate"], widget: Array(9).fill("widget"), ten: Array(10).fill("widget") };
  for (const [key, list] of [["ASSEMBLE", "mixed"], ["ASSEMBLE", "box"], ["ASSEMBLE", "crate"], ["PACK", "box"], ["PACK", "widget"], ["BIN_1", "ten"]]) {
    await page.evaluate(({ key, list }) => {
      const g = ct.game;
      g.stations[key] = list.map((kind) => ({ id: ++g.ids, kind, ...(kind === "box" ? { colors: ["red", "red", "red"] } : kind === "widget" ? { color: "red" } : {}) }));
      g.version++; ct.step(0);
    }, { key, list: kinds[list] });
    await page.waitForTimeout(400); // each hops into place
    const r = await page.evaluate((key) => {
      const m = ct.scene.factory.mach[key].position, at = ct.game.stations[key].map((it) => ct.scene.factory.items.get(it.id).o.position);
      return { spots: new Set(at.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`)).size, on: at.every((p) => Math.abs(p.x - m.x) < 1 && Math.abs(p.z - m.z) < 0.68), clickable: document.querySelectorAll(`.ct-st[data-key="${key}"] [data-pick]`).length };
    }, key);
    expect(r, `${key} with ${list}`).toEqual({ spots: kinds[list].length, on: true, clickable: kinds[list].length });
  }
});

test("working alone: once the shift runs there's no empty crew panel and nobody to yell to", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => { ct.license("Clank & Sons", "Mike"); ct.goLevel(7); });
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.evaluate(() => ct.begin());
  await expect(page.locator(".ct-side")).toBeHidden();
  await expect(page.locator("#yellForm")).toBeHidden();
  await expect(page.locator("#hands")).toBeVisible();
});
