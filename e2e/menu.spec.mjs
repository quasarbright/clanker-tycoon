// The main menu, the tutorial and saves (decision 95), in a real browser. The model is faked.
import { test, expect } from "./fixtures.mjs";

const signLicense = async (page, name = "Clank & Sons", owner = "Mike") => {
  await expect(page.locator("#licenseScreen")).toBeVisible();
  await page.fill("#licenseName", name);
  await page.fill("#licenseOwner", owner);
  await page.click("#licenseGo");
  await expect(page.locator("#boardScreen")).toBeVisible();
};
const menuCards = (page) => page.locator("#menuCards [data-menu]").evaluateAll((els) => els.map((e) => e.dataset.menu));

test("first launch: New Run and Tutorial; the first New Run plays the tutorial with Skip Tutorial, then the license", async ({ page }) => {
  await page.goto("/");
  expect(await menuCards(page)).toEqual(["new", "tutorial"]);
  await expect(page.locator("#levels")).toHaveCount(0); // level select is gone
  await page.click('[data-menu="new"]');
  await expect(page.locator("#lessonBar")).toBeVisible();
  await expect(page.locator("#lessonOf")).toHaveText("Lesson 1 of 4 · By hand");
  await expect(page.locator("#skipTutorial")).toHaveText("Skip Tutorial");
  expect(await page.evaluate(() => ct.level.id)).toBe(1);
  await page.click("#skipTutorial");
  await signLicense(page);
  await expect(page.locator("#lessonBar")).toBeHidden();
  // Seen once, New Run goes straight to the license.
  await page.click("#boardMenuBtn");
  await page.click('[data-menu="new"]');
  await expect(page.locator("#licenseScreen")).toBeVisible();
});

test("the tutorial is four lessons in order; finishing the last goes back to the menu when it was opened from there", async ({ page }) => {
  await page.goto("/");
  await page.click('[data-menu="tutorial"]');
  for (const [i, name] of ["By hand", "Boxes", "Crew", "Paint"].entries()) {
    await expect(page.locator("#lessonOf")).toHaveText(`Lesson ${i + 1} of 4 · ${name}`);
    await page.evaluate(() => { const g = ct.game; ct.begin(); g.order.forEach((l) => (l.done = l.count)); g.over = true; g.won = true; g.events.push({ type: "end" }); ct.step(0); });
    await expect(page.locator("#endScreen")).toBeVisible();
    await page.click(i < 3 ? '[data-go="next"]' : '[data-go="finish"]');
  }
  await expect(page.locator("#startScreen")).toBeVisible();
  await expect(page.locator("#lessonBar")).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem("clanker-tycoon:tutorial-seen"))).toBe("1");
});

test("a run saves itself: Continue picks it up at the board, and mid-quarter at the next shift with the crew's instructions", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("clanker-tycoon:tutorial-seen", "1"));
  await page.click('[data-menu="new"]');
  await signLicense(page, "Tinplate Goods", "Ana");
  await page.reload();
  expect(await menuCards(page)).toEqual(["continue", "new", "tutorial"]);
  await expect(page.locator('[data-menu="continue"]')).toContainText("Tinplate Goods, quarter 1");
  await expect(page.locator('[data-menu="continue"]')).toContainText("quarter 1, $100");
  await page.click('[data-menu="continue"]');
  await expect(page.locator("#boardScreen")).toBeVisible();
  // Into a quarter with a robot who has instructions, then one shift played.
  await page.evaluate(() => { ct.biz.crew = ["blip"]; ct.biz.money = 300; ct.biz.quarters = 3; ct.openBoard(); }); // board 4: three shifts
  await page.click('[data-contract$="-x"]');
  await page.click("#boardGo");
  await page.evaluate(() => {
    ct.useFakeLlm(async () => ({ reply: "On it.", instructions: "carry reds to pack", problem: "", program: `while (needs("red") > 0) { move("SUPPLY"); pickUp("red"); move("PACK"); putDown(); }` }));
    ct.hire("blip");
  });
  await page.evaluate(() => ct.give("blip", "Carry red widgets from the supply to Pack."));
  await expect.poll(() => page.evaluate(() => ct.game.workers.every((w) => w.ast && !w.compiling))).toBe(true);
  await page.evaluate(() => { const g = ct.game; ct.begin(); ct.step(1); g.order[0].done = 6; g.over = true; g.won = false; g.t = 120; g.events.push({ type: "end" }); ct.step(0); });
  await expect(page.locator("#endTitle")).toHaveText("Shift 1 done");
  const money = await page.evaluate(() => Math.floor(ct.quarter.money));
  // Left on the shift card: Continue opens shift 2, with what shipped, the funds after shift 1 and Blip's instructions.
  await page.reload();
  await page.click('[data-menu="continue"]');
  await expect(page.locator("#levelName")).toContainText("Shift 2 of 3");
  expect(await page.evaluate(() => [ct.phase, ct.quarter.done[0], Math.floor(ct.quarter.money)])).toEqual(["plan", 6, money]);
  expect(await page.evaluate(() => ct.game.workers.map((w) => [w.id, w.orders, !!w.ast]))).toEqual([["blip", "carry reds to pack", true]]);
  // Left halfway through a shift: it replays from its Start, funds as they were then.
  await page.evaluate(() => { ct.begin(); ct.step(2); });
  await page.reload();
  await page.click('[data-menu="continue"]');
  expect(await page.evaluate(() => [ct.phase, ct.quarter.shift, Math.floor(ct.quarter.money)])).toEqual(["plan", 2, money]);
});

test("Load lists every run; the trash asks Delete or Keep, and Delete shreds the file", async ({ page }) => {
  await page.goto("/");
  // Three real runs, started one after another (the newest is Rivet Brothers).
  for (const name of ["Clank & Sons", "Tinplate Goods", "Rivet Brothers"]) {
    await page.evaluate((name) => { ct.showMenu(); ct.license(name, "Mike"); ct.goLevel(7); }, name);
    await page.waitForTimeout(20);
  }
  await page.evaluate(() => ct.showMenu());
  expect(await menuCards(page)).toEqual(["continue", "new", "load", "tutorial"]);
  await expect(page.locator('[data-menu="load"]')).toContainText("3 businesses on file.");
  await page.click('[data-menu="load"]');
  await expect(page.locator("#loadScreen")).toBeVisible();
  await expect(page.locator(".ct-file-name")).toHaveText(["Rivet Brothers", "Tinplate Goods", "Clank & Sons"]); // newest first
  // A long business name shortens on the folder tab, but the owner always shows (Pam).
  await page.evaluate(() => { ct.showMenu(); ct.license("Rivet Brothers Manufacturing Company", "Mike"); ct.goLevel(7); ct.showMenu(); ct.openLoad(); });
  const tab = page.locator(".ct-file").first().locator(".ct-file-tab");
  const fits = await tab.evaluate((t) => { const r = t.getBoundingClientRect(), o = t.querySelector(".o").getBoundingClientRect(), n = t.querySelector(".n"); return { owner: o.right <= r.right && o.width > 0, cut: n.scrollWidth > n.clientWidth }; });
  expect(fits).toEqual({ owner: true, cut: true });
  await expect(tab.locator(".o")).toHaveText(", Mike");
  await page.evaluate(() => { const r = ct.listRuns()[0]; localStorage.setItem("clanker-tycoon:runs", JSON.stringify(Object.fromEntries(ct.listRuns().slice(1).map((x) => [x.id, x])))); ct.openLoad(); });
  // All files one size, in one row.
  const boxes = await page.locator(".ct-file").evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }));
  expect(new Set(boxes.map(String)).size).toBe(1);
  const tin = page.locator(".ct-file").nth(1);
  await tin.locator("[data-trash]").click();
  await expect(tin.locator(".ct-file-btns button")).toHaveText(["Delete", "Keep"]);
  await tin.locator("[data-keep]").click();
  await expect(tin.locator("[data-go]")).toHaveText("Continue");
  await tin.locator("[data-trash]").click();
  await tin.locator("[data-del]").click();
  await expect(page.locator(".ct-shred-fx .ct-shredder")).toHaveCount(1);
  await expect(page.locator(".ct-shred-fx .ct-shred-strip")).toHaveCount(20);
  // Thin, independent shreds (Mike): each strip's own paper is clipped, so it can lean and sway
  // without being cut to a column, and each comes out at its own time, speed and angle.
  const shreds = await page.locator(".ct-shred-fx .ct-shred-strip").evaluateAll((els) => els.map((s) => {
    const p = s.firstElementChild;
    return { stripClip: s.style.clipPath, paperClip: !!p.style.clipPath, wait: s.style.getPropertyValue("--wait"), feed: s.style.getPropertyValue("--feed"), rot: p.style.getPropertyValue("--rot") };
  }));
  expect(shreds.every((x) => !x.stripClip && x.paperClip)).toBe(true);
  for (const k of ["wait", "feed", "rot"]) expect(new Set(shreds.map((x) => x[k])).size).toBeGreaterThan(15);
  await expect(page.locator(".ct-file")).toHaveCount(2, { timeout: 5000 });
  expect(await page.evaluate(() => ct.listRuns().map((r) => r.name))).toEqual(["Rivet Brothers", "Clank & Sons"]);
  // Continue from a file opens that run's board.
  await page.locator(".ct-file").nth(1).locator("[data-go]").click();
  await expect(page.locator("#boardScreen")).toBeVisible();
  await expect(page.locator("#boardBiz")).toContainText("Clank & Sons");
});

test("a run that ends leaves the file after its newspaper", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => { ct.license("Clank & Sons", "Mike"); ct.goLevel(7); });
  expect(await page.evaluate(() => ct.listRuns().length)).toBe(1);
  await page.evaluate(() => { ct.biz.rep = 0; ct.openBoard(); });
  await expect(page.locator("#gameoverScreen")).toBeVisible();
  expect(await page.evaluate(() => ct.listRuns().length)).toBe(0);
});

test("Levels is gone: every way out says Main Menu, and the lender's slip has no tape (Mike)", async ({ page }) => {
  await page.goto("/");
  for (const id of ["#menuBtn", "#boardMenuBtn", "#gameoverMenu"]) await expect(page.locator(id)).toHaveText("Main Menu");
  expect(await page.evaluate(() => getComputedStyle(document.querySelector("#lenderSlip"), "::before").content)).toBe("none");
});

test("a new run never brings the last run's robots onto its floor", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => { localStorage.setItem("clanker-tycoon:tutorial-seen", "1"); ct.license("Clank & Sons", "Mike"); ct.goLevel(7); ct.biz.quarters = 1; ct.biz.crew = ["dot"]; ct.openBoard(); });
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.evaluate(() => ct.hire("dot"));
  await page.evaluate(() => { ct.showMenu(); ct.newRun(); });
  await page.fill("#licenseName", "Rivet Brothers");
  await page.fill("#licenseOwner", "Mike");
  await page.click("#licenseGo");
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  expect(await page.evaluate(() => ct.game.workers.length)).toBe(0);
});

test("a browser that can't draw 3D says so instead of showing an empty page", async ({ page }) => {
  await page.addInitScript(() => { const real = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/.test(kind) ? null : real.call(this, kind, ...a); }; });
  await page.goto("/");
  await expect(page.locator("#no3d")).toBeVisible();
  await expect(page.locator("#startScreen")).toBeHidden();
});

test("every second shift of a quarter is a night shift, in looks only", async ({ page }) => {
  await page.goto("/");
  const seen = [];
  for (const id of ["plan-ready", "plan-night"]) { await page.goto(`/?case=${id}`); await expect(page.locator(`body[data-case="${id}"]`)).toBeAttached(); seen.push(await page.evaluate(() => document.body.classList.contains("night"))); }
  expect(seen).toEqual([false, true]);
});

test("money is written one way: thousands get a comma everywhere", async ({ page }) => {
  await page.goto("/");
  for (const id of ["menu-saves", "load", "bot-crowd", "end-shipped", "end-over", "board-signed"]) {
    await page.goto(`/?case=${id}`);
    await expect(page.locator(`body[data-case="${id}"]`)).toBeAttached();
    expect(await page.evaluate(() => document.body.innerText.match(/\$\d{4,}/g)), id).toBeNull();
  }
});

test("a lesson is named once, in the lesson bar", async ({ page }) => {
  await page.goto("/?case=tutorial");
  await expect(page.locator('body[data-case="tutorial"]')).toBeAttached();
  await expect(page.locator("#lessonBar")).toBeVisible();
  await expect(page.locator("#levelName")).toBeHidden();
});

test("the menu's bottom lines never run into each other or the menu, at small windows too, locally and on the web", async ({ page }) => {
  for (const url of ["/?log&case=menu-saves", "/?llm=openrouter&case=menu-saves"]) {
    await page.goto(url);
    await expect(page.locator('body[data-case="menu-saves"]')).toBeAttached();
    await expect(page.locator("#downloadLog")).toBeVisible();
    for (const [width, height] of [[900, 700], [1024, 640], [1024, 768], [1180, 720], [1181, 720], [1280, 720], [1440, 761], [1440, 870], [1440, 871], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      expect(await page.evaluate(() => {
        const text = (e) => { const r = document.createRange(); r.selectNodeContents(e.shadowRoot ?? e); return r.getBoundingClientRect(); };
        const all = [["footer", text(document.querySelector("mike-footer"))], ["model", text(document.querySelector("#backendNote"))], ["log", text(document.querySelector("#downloadLog"))],
          ...[...document.querySelectorAll(".ct-menu-card, .ct-access")].map((e) => [e.className, e.getBoundingClientRect()])].filter(([, r]) => r.width);
        const hits = all.length < 5 ? ["something is missing"] : [];
        for (const [n, r] of all) if (r.top < 0 || r.bottom > innerHeight || r.right > innerWidth) hits.push(`${n} is off the page`);
        const logo = document.querySelector(".ct-logo svg").getBoundingClientRect();
        if (logo.top < 0) hits.push("the logo is cut off");
        for (const [i, [n, a]] of all.entries()) for (const [m, b] of all.slice(i + 1))
          if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) hits.push(`${n} on ${m}`);
        return hits;
      }), `${url} at ${width}x${height}`).toEqual([]);
    }
  }
});
