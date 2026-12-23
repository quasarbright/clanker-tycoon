// What robots know and say around a shift: a machine in storage, a worn-out machine, being taken
// off a shift, and leaving in the middle of one (all from the facelift playtest).
import { test, expect } from "./fixtures.mjs";

/** Opens a staged screen: storage is a throwaway copy, and robots answer from a script. */
async function open(page, id) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`/?case=${id}`);
  await expect(page.locator(`body[data-case="${id}"]`)).toBeAttached();
  return errors;
}
const PAINT = 'while (true) { move("SUPPLY"); pickUp("red"); move("PAINT"); paint("blue"); move("PACK"); putDown(); }';
/** A painter that answers from what the prompt says is on the floor, as a model would. */
const painter = (page) => page.evaluate((PAINT) => {
  window.reads = 0;
  ct.useFakeLlm(async ({ system }) => {
    window.reads++;
    const stored = /In storage, not on the floor yet[^\n]*Paint/.test(system);
    return { reply: "Blue it is.", instructions: "Paint red widgets blue and put them in Pack.", problem: stored ? "The paint machine's still in storage." : "", program: stored ? "" : PAINT, onPurpose: true };
  });
}, PAINT);
const chip = (page, id) => page.locator(`#crew [data-open="${id}"]`);
const place = (page, on) => page.evaluate((on) => {
  const f = ct.biz.floor;
  if (on) { f.storage = f.storage.filter((k) => k !== "PAINT"); f.at.PAINT = 1; } else { delete f.at.PAINT; f.storage.push("PAINT"); }
  f.fresh = [];
  ct.relayout();
}, on);

test("a painter reads their instructions again when their machine is placed, and when it goes back in storage", async ({ page }) => {
  const errors = await open(page, "plan-empty");
  await painter(page);
  await place(page, false);
  await page.evaluate(() => { ct.hire("vex"); return ct.give("vex", "Paint red widgets blue and put them in Pack."); });
  await expect(chip(page, "vex")).toContainText("Can't do this");
  await expect(page.locator("#chat")).toContainText("still in storage");
  await place(page, true);
  await expect(chip(page, "vex")).toContainText("Ready");
  await expect(page.locator("#goBtn")).toBeEnabled();
  expect(await page.evaluate(() => window.reads)).toBe(2);
  // Laying the floor out again with nothing changed for them asks nobody.
  await page.evaluate(() => ct.relayout());
  await expect(chip(page, "vex")).toContainText("Ready");
  expect(await page.evaluate(() => window.reads)).toBe(2);
  await place(page, false);
  await expect(chip(page, "vex")).toContainText("Can't do this");
  expect(errors).toEqual([]);
});

test("stuck at a worn-out machine reads 'Waiting for service' on the chip and over the robot, until it's serviced", async ({ page }) => {
  await open(page, "bot-worn");
  await expect(chip(page, "vex")).toContainText("Waiting for service");
  await expect(page.locator('.ct-bot[data-id="vex"] .ct-wait, .ct-wait')).toHaveText(/waiting for\s*service/);
  await page.evaluate(() => { ct.game.wear.PAINT = 0; ct.step(0.03); });
  await expect(chip(page, "vex")).toContainText("Working");
  await expect(page.locator(".ct-wait")).toHaveCount(0);
});

test("taken off a shift, a robot keeps their instructions and chat; a save keeps them too", async ({ page }) => {
  const errors = await open(page, "plan-ready");
  const before = await page.evaluate(() => { const w = ct.worker("blip"); return { orders: w.orders, log: w.log.map((l) => l.text) }; });
  await chip(page, "blip").click();
  await page.locator("[data-fire]").click();
  await expect(chip(page, "blip")).toHaveCount(0);
  // Leave, and continue from the save.
  await page.evaluate(() => { ct.showMenu(); ct.resumeRun(ct.listRuns()[0]); });
  await page.locator('[data-hire="blip"]').click();
  await expect(chip(page, "blip")).toContainText("Ready");
  const after = await page.evaluate(() => { const w = ct.worker("blip"); return { orders: w.orders, log: w.log.map((l) => l.text), kept: Object.keys(ct.biz.offShift) }; });
  expect(after.orders).toBe(before.orders);
  expect(after.log.slice(0, before.log.length)).toEqual(before.log);
  expect(after.log.at(-1)).toBe("Back on shift");
  expect(after.kept).toEqual([]);
  expect(errors).toEqual([]);
});

test("back in a later quarter, their instructions are checked against its contracts", async ({ page }) => {
  await open(page, "plan-ready");
  await page.evaluate(() => {
    ct.worker("blip").orders = ct.worker("blip").scope = "Carry red widgets to Pack.";
    document.querySelector('#crew [data-open="blip"]').click();
    document.querySelector("[data-fire]").click();
    ct.biz.offShift.blip.quarter--; // they were last on a quarter ago
    for (const l of [...ct.level.order, ...ct.game.order]) l.color = "green";
    ct.useFakeLlm(async () => ({ problem: "My instructions say red, and you want green now." }));
    ct.hire("blip");
  });
  await expect(chip(page, "blip")).toContainText("Needs new instructions");
  await expect(page.locator("#chat")).toContainText("you want green now");
});

test("taken off while still reading, they read again when they're back", async ({ page }) => {
  await open(page, "plan-reading");
  await page.evaluate(() => {
    document.querySelector('#crew [data-open="blip"]').click();
    document.querySelector("[data-fire]").click();
    ct.useFakeLlm(async () => ({ reply: "On it.", instructions: "Carry reds.", problem: "", program: 'while (true) { move("SUPPLY"); pickUp("red"); move("PACK"); putDown(); }' }));
    ct.hire("blip");
  });
  await expect(chip(page, "blip")).toContainText("Ready");
});

test("the pause card says leaving starts the shift over, only when it does", async ({ page }) => {
  await open(page, "bot-paused");
  await expect(page.locator("#leaveNote")).toBeVisible();
  await expect(page.locator("#leaveNote")).toHaveText("Main Menu starts this shift over when you come back.");
  // Before Start there's nothing to lose, and a lesson isn't saved.
  await open(page, "plan-ready");
  await page.evaluate(() => ct.setPaused(true));
  await expect(page.locator("#leaveNote")).toBeHidden();
  await open(page, "tutorial");
  await page.evaluate(() => { ct.begin(); ct.setPaused(true); });
  await expect(page.locator("#leaveNote")).toBeHidden();
});
