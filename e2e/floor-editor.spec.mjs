// The floor editor (decision 85): before a shift you arrange your business's floor. Bought
// machines wait in storage and Edit floor pulses until you place them or keep them there (Mike).
import { test, expect } from "./fixtures.mjs";

async function toPlan(page, { buy = [] } = {}) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto("/");
  await page.evaluate(() => ct.license("Clank & Sons", "Mike"));
  await page.evaluate(() => ct.goLevel(7));
  await page.evaluate((buy) => { ct.biz.money = 900; for (const id of buy) ct.buy(id); ct.renderBoard(); }, buy);
  const [small] = await page.locator("[data-contract]").evaluateAll((els) => els.map((e) => e.dataset.contract));
  await page.click(`[data-contract="${small}"]`);
  await page.click("#boardGo");
  await expect(page.locator("#goBtn")).toBeVisible();
  return errors;
}
const center = async (loc) => { const r = await loc.boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
/** The camera glides up over the floor; wait for it to stop before measuring anything. */
const settled = (page) => page.evaluate(() => { ct.scene.world.settle(); ct.step(0); });
async function dragTo(page, from, to) {
  const a = await center(from), b = await center(to);
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
}

test("a bought machine waits in storage: Edit floor pulses with a count, and Keep in storage stops it", async ({ page }) => {
  const errors = await toPlan(page, { buy: ["paint"] });
  await expect(page.locator("#editFloorBtn")).toHaveClass(/is-new/);
  await expect(page.locator("#storageBadge")).toHaveText("1");
  await expect(page.locator("#newNote")).toContainText("New: Paint");
  await page.click("#keepStored");
  await expect(page.locator("#editFloorBtn")).not.toHaveClass(/is-new/);
  await expect(page.locator("#storageBadge")).toHaveText("1", { timeout: 1000 }); // still in storage
  await expect(page.locator("#newNote")).toBeHidden();
  // Start leaves what you kept in storage where it is.
  await page.evaluate(() => ct.begin());
  expect(await page.evaluate(() => ct.level.stations.includes("PAINT"))).toBe(false);
  expect(errors).toEqual([]);
});

test("Start places a new machine you didn't place in the nearest free slot", async ({ page }) => {
  await toPlan(page, { buy: ["paint"] });
  await page.evaluate(() => ct.begin());
  expect(await page.evaluate(() => ct.level.stations.includes("PAINT"))).toBe(true);
  expect(await page.evaluate(() => ct.biz.floor.storage)).toEqual([]);
  await expect(page.locator('.ct-st[data-key="PAINT"]')).toBeVisible();
});

test("drag from storage to a slot, drag onto a taken slot to swap, Done keeps the crew and their instructions", async ({ page }) => {
  const errors = await toPlan(page, { buy: ["paint"] });
  await page.evaluate(() => {
    ct.useFakeLlm(async () => ({ reply: "On it.", instructions: "carry reds", problem: "", program: 'while (needsAny() > 0) { move("SUPPLY"); pickUp("red"); move("PACK"); putDown(); }' }));
    ct.hire("blip");
  });
  await page.evaluate(() => ct.give("blip", "Carry red widgets to Pack."));
  await expect.poll(() => page.evaluate(() => ct.game.workers.every((w) => w.ast && !w.compiling))).toBe(true);
  await page.click("#editFloorBtn");
  await expect(page.locator("body")).toHaveClass(/is-editing/);
  await expect(page.locator("#goBtn")).toBeHidden();
  await settled(page);
  await expect(page.locator(".ct-slot")).toHaveCount(8);
  await expect(page.locator(".ct-stored")).toContainText("Paint");
  await expect(page.locator(".ct-stored")).toContainText("New");
  // Storage → slot 1.
  await dragTo(page, page.locator('.ct-stored[data-move="PAINT"]'), page.locator('[data-slot="1"]'));
  expect(await page.evaluate(() => ct.biz.floor.at.PAINT)).toBe(1);
  await expect(page.locator(".ct-storage-empty")).toBeVisible();
  // Pack (slot 3) onto Bin 2 (slot 6): the two swap, with the swap shown while dragging.
  const pack = page.locator('.ct-st[data-move="PACK"]');
  const a = await center(pack), b = await center(page.locator('[data-slot="6"]'));
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await expect(page.locator('[data-slot="6"]')).toHaveClass(/is-swap/);
  await expect(page.locator('[data-slot="6"] .ct-slot-tag')).toHaveText("Swap with Bin 2");
  await expect(page.locator('[data-slot="3"]')).toHaveText("Bin 2 goes here");
  await page.mouse.up();
  expect(await page.evaluate(() => ({ ...ct.biz.floor.at }))).toEqual({ SUPPLY: 5, PACK: 6, BIN_1: 0, BIN_2: 3, PAINT: 1 });
  // A machine dropped in storage leaves the floor.
  await dragTo(page, page.locator('.ct-st[data-move="BIN_1"]'), page.locator("#storage"));
  expect(await page.evaluate(() => ct.biz.floor.storage)).toEqual(["BIN_1"]);
  // Supply moves (decision 88) but can't be pushed into storage by a machine from storage.
  await dragTo(page, page.locator('.ct-st[data-move="SUPPLY"]'), page.locator('[data-slot="0"]'));
  expect(await page.evaluate(() => ct.biz.floor.at.SUPPLY)).toBe(0);
  const s1 = await center(page.locator('.ct-stored[data-move="BIN_1"]')), s2 = await center(page.locator('[data-slot="0"]'));
  await page.mouse.move(s1.x, s1.y); await page.mouse.down();
  await page.mouse.move(s2.x, s2.y, { steps: 6 });
  await expect(page.locator('[data-slot="0"] .ct-slot-tag')).toHaveText("Supply can't go in storage");
  await page.mouse.up();
  expect(await page.evaluate(() => [ct.biz.floor.at.SUPPLY, ct.biz.floor.storage])).toEqual([0, ["BIN_1"]]);
  await dragTo(page, page.locator('.ct-st[data-move="SUPPLY"]'), page.locator("#storage"));
  expect(await page.evaluate(() => ct.biz.floor.at.SUPPLY)).toBe(0);
  // Bolted down: the dock can't be picked up.
  await expect(page.locator('.ct-st.is-anchor[data-key="DOCK"]')).not.toHaveAttribute("data-move", /./);
  await page.click("#doneEditBtn");
  await expect(page.locator("body")).not.toHaveClass(/is-editing/);
  const L = await page.evaluate(() => ({ stations: ct.level.stations, pack: ct.level.positions.PACK }));
  expect(L.stations).toEqual(["SUPPLY", "BIN_2", "PACK", "PAINT", "DOCK"]);
  expect(L.pack).toEqual({ x: 34, y: 56 });
  // Same crew, same instructions, on the new floor.
  expect(await page.evaluate(() => ct.game.workers.map((w) => [w.id, !!w.ast, w.orders]))).toEqual([["blip", true, "carry reds"]]);
  // Pack's element is over the 3D machine, which stands where the layout says.
  await expect.poll(() => page.evaluate(() => {
    const r = document.querySelector('.ct-st[data-key="PACK"]').getBoundingClientRect(), at = ct.scene.at(34, 56, 0.4);
    return at.x > r.left && at.x < r.right && at.y > r.top && at.y < r.bottom;
  })).toBe(true);
  expect(errors).toEqual([]);
});

test("the editor is only before a shift: no Edit floor once it runs, nor on the tutorial levels", async ({ page }) => {
  await toPlan(page);
  await expect(page.locator("#editFloorBtn")).toBeVisible();
  await page.evaluate(() => ct.begin());
  await expect(page.locator("#editFloorBtn")).toBeHidden();
  await page.goto("/");
  await page.evaluate(() => ct.goLevel(5));
  await expect(page.locator("#goBtn")).toBeVisible();
  await expect(page.locator("#floorEdit")).toBeHidden();
});

test("the assembler: bought, placed, a crates contract on the board, and Assembly to train", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => ct.license("Clank & Sons", "Mike"));
  await page.evaluate(() => ct.goLevel(7));
  // Quarter 5: the assembler and crates arrive (decision 94).
  await page.evaluate(() => { ct.biz.quarters = 4; ct.biz.crew = ["blip", "pip"]; ct.biz.money = 900; ct.buy("assembler"); ct.buy("paint"); ct.openBoard(); });
  await expect(page.locator("#offers")).toContainText("Crates");
  await expect(page.locator("#offers")).toContainText("Each crate is a red, a blue and a green box.");
  // What you have is "Owned so far" (Mike), never "Bought so far".
  await expect(page.locator("#machines")).toContainText("Owned so far: Assembler, Paint.");
  await expect(page.locator("#machines")).not.toContainText("Bought so far");
  await page.locator('[data-train-open="pip"]').click();
  await expect(page.locator(".ct-train-menu")).toContainText("Assembly");
});

// Moving stations straight on the floor (Mike picked Pam's mock on the canvas, 2026-12-04).
test("before Start, drag a station straight on the floor with no editor open: Supply onto Pack swaps them, crew and instructions kept", async ({ page }) => {
  const errors = await toPlan(page);
  await page.evaluate(() => {
    ct.useFakeLlm(async () => ({ reply: "On it.", instructions: "carry reds", problem: "", program: 'while (needsAny() > 0) { move("SUPPLY"); pickUp("red"); move("PACK"); putDown(); }' }));
    ct.hire("blip");
  });
  await page.evaluate(() => ct.give("blip", "Carry red widgets to Pack."));
  await expect.poll(() => page.evaluate(() => ct.game.workers.every((w) => w.ast && !w.compiling))).toBe(true);
  await expect(page.locator("#editFloorBtn svg")).toBeVisible(); // Edit floor carries the move icon
  // Pointing at a movable station: gold outline, the move handle, "Drag to move".
  const supply = page.locator('.ct-st[data-key="SUPPLY"]');
  await supply.hover();
  await expect(supply.locator(".ct-quick-handle")).toBeVisible();
  await expect(supply.locator(".ct-move-tip")).toBeVisible();
  // The handle sits at the corner, clear of the station's name in the middle (Pam).
  const [hb, lb] = await Promise.all([supply.locator(".ct-quick-handle").boundingBox(), supply.boundingBox()]);
  expect(hb.x).toBeGreaterThan(lb.x + lb.width * 0.75);
  await expect(supply.locator(".ct-move-tip")).toHaveText("Drag to move");
  expect(await supply.evaluate((el) => getComputedStyle(el, "::before").borderColor)).toBe(await page.evaluate(() => getComputedStyle(document.body).getPropertyValue("--accent").trim()).then((hex) => {
    const n = parseInt(hex.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`;
  }));
  // The Dock and your desk are bolted down: nothing to grab.
  await page.locator('.ct-st[data-key="DOCK"]').hover();
  await expect(page.locator('.ct-st[data-key="DOCK"] .ct-quick-handle')).toHaveCount(0);
  await expect(page.locator('.ct-st[data-key="DOCK"]')).not.toHaveClass(/is-quick/);
  // Quarter 1 points at the swap.
  await expect(page.locator(".ct-swap-hint")).toContainText("Swap Supply and Pack");
  // Drag Supply onto Pack: the editor's slots and tags show while dragging, then you're back on the floor.
  const a = await center(supply), b = await center(page.locator('.ct-st[data-key="PACK"]'));
  await page.mouse.move(a.x, a.y); await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await expect(page.locator("body")).toHaveClass(/is-editing/);
  await expect(page.locator('[data-slot="3"] .ct-slot-tag')).toHaveText("Swap with Pack");
  await expect(page.locator('[data-slot="5"]')).toHaveText("Pack goes here");
  await page.mouse.up();
  await expect(page.locator("body")).not.toHaveClass(/is-editing/);
  expect(await page.evaluate(() => ({ ...ct.biz.floor.at }))).toEqual({ SUPPLY: 3, PACK: 5, BIN_1: 0, BIN_2: 6 });
  expect(await page.evaluate(() => [ct.level.positions.SUPPLY, ct.level.positions.PACK])).toEqual([{ x: 34, y: 37 }, { x: 70, y: 37 }]);
  expect(await page.evaluate(() => ct.game.workers.map((w) => [w.id, !!w.ast, w.orders]))).toEqual([["blip", true, "carry reds"]]);
  // Swapped, so the hint has done its job; the clock hasn't started and you didn't walk anywhere.
  await expect(page.locator(".ct-swap-hint")).toHaveCount(0);
  expect(await page.evaluate(() => [document.body.dataset.phase, ct.game.t])).toEqual(["plan", 0]);
  // A plain click on a station is still just a click (no drag, no editor).
  await page.locator('.ct-st[data-key="PACK"]').click();
  await expect(page.locator("body")).not.toHaveClass(/is-editing/);
  expect(errors).toEqual([]);
});

test("mid-shift a station shows nothing to drag and doesn't move", async ({ page }) => {
  await toPlan(page);
  await page.evaluate(() => ct.begin());
  const supply = page.locator('.ct-st[data-key="SUPPLY"]');
  await supply.hover();
  await expect(supply.locator(".ct-quick-handle")).toHaveCount(0);
  await expect(supply.locator(".ct-move-tip")).toHaveCount(0);
  await expect(page.locator(".ct-swap-hint")).toHaveCount(0);
  await dragTo(page, supply, page.locator('.ct-st[data-key="PACK"]'));
  await expect(page.locator("body")).not.toHaveClass(/is-editing/);
  expect(await page.evaluate(() => ct.biz.floor.at.SUPPLY)).toBe(5);
});

test("the Supply and Pack swap hint is quarter 1 only; Drag to move stays every quarter", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => ct.license("Clank & Sons", "Mike"));
  await page.evaluate(() => { ct.goLevel(7); ct.biz.quarters = 1; ct.biz.money = 300; ct.openBoard(); });
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await expect(page.locator("#goBtn")).toBeVisible();
  expect(await page.evaluate(() => ct.biz.floor.at.SUPPLY)).toBe(5); // still the untidy starting floor
  await expect(page.locator(".ct-swap-hint")).toHaveCount(0);
  const supply = page.locator('.ct-st[data-key="SUPPLY"]');
  await supply.hover();
  await expect(supply.locator(".ct-quick-handle")).toBeVisible();
  await expect(supply.locator(".ct-move-tip")).toBeVisible();
  await expect(supply.locator(".ct-move-tip")).toHaveText("Drag to move");
});

test("dropping one machine on another works wherever you aim: its sign, its middle or its foot, slow or quick, and the floor holds still", async ({ page }) => {
  await toPlan(page);
  await settled(page);
  for (const grabAt of [0.5, 0.8]) for (const dropAt of [...(grabAt === 0.5 ? [0.12] : []), 0.35, 0.5, 0.65, 0.85]) {
    await page.evaluate(() => { Object.assign(ct.biz.floor, { at: { SUPPLY: 5, PACK: 3, BIN_1: 0, BIN_2: 6 }, storage: [] }); ct.relayout(); });
    await settled(page);
    // The machines glide back to their slots first.
    let was = null;
    await expect.poll(async () => { const now = (await page.locator('.ct-st[data-key="SUPPLY"]').boundingBox()).x, still = now === was; was = now; return still; }, { intervals: [250] }).toBe(true);
    const a = await page.locator('.ct-st[data-key="SUPPLY"]').boundingBox(), b = await page.locator('.ct-st[data-key="PACK"]').boundingBox();
    await page.mouse.move(a.x + a.width / 2, a.y + a.height * grabAt); await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height * dropAt, { steps: grabAt === 0.5 ? 2 : 8 });
    await page.evaluate(() => ct.step(0));
    const dock = await page.evaluate(() => ct.scene.at(89, 37).x);
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => ct.scene.at(89, 37).x)).toBeCloseTo(dock, 0);
    await page.mouse.up();
    expect(await page.evaluate(() => [ct.biz.floor.at.SUPPLY, ct.biz.floor.at.PACK]), `grabbed at ${grabAt}, dropped at ${dropAt}`).toEqual([3, 5]);
  }
});

test("quarter 1, alone: Edit floor still has its storage", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => { ct.license("Clank & Sons", "Mike"); ct.goLevel(7); });
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.click("#editFloorBtn");
  await expect(page.locator("#storage")).toBeVisible();
  await page.click("#doneEditBtn");
  await expect(page.locator(".ct-side")).toBeHidden();
});
