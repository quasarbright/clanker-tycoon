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

test("what you can do sits beside you: never over the machine you're at, whose tooltip stays away; a worn-out machine offers no paint", async ({ page }) => {
  for (const id of ["you-supply", "you-carry", "you-paint-choices"]) {
    await page.goto(`/?case=${id}`);
    await expect(page.locator(`body[data-case="${id}"]`)).toBeAttached();
    const r = await page.evaluate(() => {
      ct.scene.world.settle(); ct.step(0);
      const st = ct.game.player.station, m = ct.scene.machine(st), el = document.querySelector(`.ct-st[data-key="${st}"]`);
      const a = document.querySelector("#hands .ct-hands-acts .ct-btn").getBoundingClientRect(), you = ct.scene.person("you");
      const other = [...document.querySelectorAll(".ct-st")].filter((e) => e !== el);
      return { beside: a.left >= you.x + you.w, low: a.top > m.y + m.h * 0.5, tip: el.dataset.tooltip ?? null, others: other.every((e) => e.dataset.tooltip) };
    });
    expect(r, id).toEqual({ beside: true, low: true, tip: null, others: true });
  }
  const labels = await page.evaluate(() => { ct.game.wear[ct.game.player.station] = 100; return ct.playerActions().map((a) => a.label); });
  expect(labels[0]).toBe("Service the machine");
  expect(labels.join()).not.toContain("Paint ");
});

test("everything on a shop card stays inside it, at every size, broke or not", async ({ page }) => {
  for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }, { width: 1920, height: 1080 }, { width: 2560, height: 1440 }]) {
    await page.setViewportSize(size);
    for (const id of ["board-open", "board-broke", "board-crates"]) {
      await page.goto(`/?case=${id}`);
      await expect(page.locator(`body[data-case="${id}"]`)).toBeAttached();
      const out = await page.evaluate(async () => {
        await document.fonts.ready;
        return [...document.querySelectorAll(".ct-biz-bot")].flatMap((c) => {
          const r = c.getBoundingClientRect();
          return [...c.querySelectorAll("*")].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (b.right > r.right - 4 || b.bottom > r.bottom - 1); }).map((e) => `${c.querySelector("b").textContent}: ${e.className || e.tagName}`);
        });
      });
      expect(out, `${id} at ${size.width}`).toEqual([]);
    }
  }
});

test("a machine's words fit its card whole, whatever is on offer and whether it's your first or second", async ({ page }) => {
  await page.goto("/?case=board-open");
  await expect(page.locator('body[data-case="board-open"]')).toBeAttached();
  for (const [width, height] of [[1200, 720], [1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    const { seen, bad } = await page.evaluate(async () => {
      await document.fonts.ready;
      const seen = new Set(), bad = new Set();
      for (const own of [[], ["paint"], ["paint", "assembler"]]) for (const money of [900, 25]) for (let quarters = 4; quarters < 16; quarters++) {
        Object.assign(ct.biz, { quarters, money: 9999, machines: [], upgrades: [], boughtNow: [] });
        for (const id of own) ct.buy(id);
        Object.assign(ct.biz, { boughtNow: [], money });
        ct.renderBoard();
        for (const card of document.querySelectorAll("#machines .ct-machine")) {
          const blurb = card.querySelector(".ct-biz-blurb"), name = `${card.querySelector("b").textContent}${/This is/.test(blurb.textContent) ? " (second)" : ""}`;
          seen.add(name);
          if (blurb.getBoundingClientRect().bottom > card.getBoundingClientRect().bottom - 2) bad.add(`${name} runs out of its card`);
          if (blurb.scrollHeight > blurb.clientHeight + 1) bad.add(`${name} is cut short`);
        }
      }
      return { seen: [...seen], bad: [...bad] };
    });
    expect(seen).toEqual(expect.arrayContaining(["Sturdy paint machine (second)", "Assembler (second)", "Paint machine", "Bigger pack table"]));
    expect(bad, `${width}x${height}`).toEqual([]);
  }
});
