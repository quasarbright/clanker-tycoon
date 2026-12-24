// Level 7, "Your business", in a real browser: the board between quarters (contracts, the lender,
// recruit, training, machines), the floor, and the end-of-quarter card. The model is faked.
import { test, expect } from "./fixtures.mjs";

/** Open the page, watch the console, and open level 7's board, at quarter `q` + 1 (0: the first). */
async function openBoard(page, q = 0, crew = ["blip", "pip"]) {
  const errors = [];
  page.on("console", (m) => { if ((m.type() === "error" || m.type() === "warning") && !m.text().includes("GL Driver Message")) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.evaluate(() => ct.license("Clank & Sons", "Mike")); // skip the license (its own test below)
  await page.evaluate(() => ct.goLevel(7));
  await expect(page.locator("#boardScreen")).toBeVisible();
  // Most of these tests are about a crew: they give the business the two robots runs used to start
  // with. A run itself starts with just you (decision 95, its own test below).
  await page.evaluate(({ q, crew }) => { ct.biz.quarters = q; ct.biz.crew = crew; ct.openBoard(); }, { q, crew });
  return errors;
}
/** Every section open (quarter 4 on, decision 94). */
const ALL_OPEN = 3;
const contracts = (page) => page.locator("[data-contract]");
/** Board 4 is the first three-shift quarter (decision 103); its side contract is red, so it needs no machine. */
const LONG = 3;
const pickSide = (page) => page.click('[data-contract$="-x"]');
/** Finish the running quarter's shift as if `fill` boxes of each contract shipped (all, by default). */
const endShift = (page, fill = []) => page.evaluate((fill) => {
  ct.begin(); ct.step(1);
  const g = ct.game;
  g.order.forEach((l, i) => (l.done = Math.min(l.count, fill[i] ?? l.count)));
  g.over = true; g.won = g.order.every((l) => l.done >= l.count); g.t = 120;
  g.events.push({ type: "end" }); ct.step(0);
}, fill);

test("the board fits the window, board 1 offers one contract and board 2 Small and Large, and Start waits for a pick", async ({ page }) => {
  const errors = await openBoard(page);
  await expect(contracts(page)).toHaveCount(1); // board 1: just 3 red (decision 103)
  await expect(page.locator("[data-contract] .ct-size-name")).toHaveText("Take it");
  await expect(page.locator("#boardShifts")).toHaveText("1 shift. Every contract is due at the end of it.");
  await page.evaluate(() => { ct.biz.quarters = 1; ct.openBoard(); });
  await expect(contracts(page)).toHaveCount(2); // no side contract on boards 1 and 2 (decision 94)
  await page.evaluate(() => { ct.biz.quarters = 0; ct.openBoard(); });
  await expect(page.locator("#boardGo")).toBeDisabled();
  await expect(page.locator("#boardNote")).toHaveText("← Pick a contract first");
  await expect(page.locator("#forecast")).toBeEmpty();
  const scroll = await page.evaluate(() => {
    const o = document.querySelector("#boardScreen");
    return { overlay: o.scrollHeight > o.clientHeight + 1, page: document.documentElement.scrollHeight > innerHeight };
  });
  expect(scroll).toEqual({ overlay: false, page: false });
  expect(errors).toEqual([]);
});

test("Small and Large are one choice; a painted contract needs a paint machine", async ({ page }) => {
  await openBoard(page, 2); // board 3: green Small and Large, a red side contract
  const [small, large, side] = await contracts(page).evaluateAll((els) => els.map((e) => e.dataset.contract));
  await expect(page.locator(`[data-contract="${small}"]`)).toBeDisabled();
  await expect(page.locator(`[data-contract="${side}"]`)).toBeEnabled();
  await page.evaluate(() => { ct.biz.money = 500; ct.renderBoard(); });
  await page.click('[data-buy="paint"]');
  await page.click(`[data-contract="${small}"]`);
  await page.click(`[data-contract="${large}"]`);
  await expect(page.locator(".ct-size.is-on")).toHaveCount(1);
  await expect(page.locator(`[data-contract="${large}"]`)).toHaveClass(/is-on/);
  await expect(page.locator("#boardGo")).toBeEnabled();
  await expect(page.locator("#forecast")).toContainText("Contracts pay");
});

test("the shop opens a section a quarter: dated shutters, then Now open (decision 94)", async ({ page }) => {
  await openBoard(page);
  const shut = () => page.locator(".ct-shop-col.is-shut").evaluateAll((els) => els.map((e) => [e.dataset.section, e.querySelector(".ct-opens").textContent]));
  expect(await shut()).toEqual([["recruit", "Opens quarter 2"], ["machines", "Opens quarter 3"], ["training", "Opens quarter 4"]]);
  await expect(page.locator("[data-recruit], [data-buy], [data-train-open], .ct-lender-peek").locator("visible=true")).toHaveCount(0);
  await expect(page.locator(".ct-now-open")).toHaveCount(0);
  for (const [q, part] of [[1, "recruit"], [2, "machines"], [3, "training"]]) {
    await page.evaluate((q) => { ct.biz.quarters = q; ct.openBoard(); }, q);
    await expect(page.locator(".ct-now-open")).toHaveCount(1);
    await expect(page.locator(`[data-section="${part}"] .ct-now-open`)).toHaveText("Now open");
    await expect(page.locator(`[data-section="${part}"]`)).not.toHaveClass(/is-shut/);
  }
  await expect(page.locator(".ct-shutter")).toHaveCount(0);
  // The Assembler joins Machines in quarter 5.
  await page.evaluate(() => { ct.biz.money = 9999; ct.renderBoard(); });
  await expect(page.locator('[data-buy="assembler"]')).toHaveCount(0);
  await page.evaluate(() => { ct.biz.quarters = 4; ct.openBoard(); });
  expect(await page.evaluate(() => ct.biz && document.querySelectorAll(".ct-shutter").length)).toBe(0);
});

test("the board lines up: one height per row of contracts, header blocks and shop cards, buttons in one spot (Pam, Mike)", async ({ page }) => {
  await openBoard(page, ALL_OPEN);
  // The fullest board: a crates contract, five robots, two loans, lowered reputation, the lender peeking.
  await page.evaluate(() => { const b = ct.biz; b.quarters = 4; b.money = 900; ct.buy("paint"); ct.buy("assembler"); b.crew.push("dot", "gary", "rusty");
    b.trained.pip = ["painting", "repair"]; b.loans = [110, 275]; b.rep = 5; b.money = 60; b.boughtNow = []; ct.openBoard(); });
  await page.locator("[data-contract]:not([disabled])").first().click();
  const m = await page.evaluate(() => {
    const vis = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetParent);
    const box = (e) => e.getBoundingClientRect();
    const offers = vis(".ct-offer").map(box), go = box(document.querySelector(".ct-board-go"));
    const cards = vis(".ct-shop-list > .ct-biz-bot");
    return {
      offerHeights: new Set(offers.map((r) => Math.round(r.height))).size,
      goTop: Math.round(go.top - offers[0].top), goBottom: Math.round(go.bottom - offers[0].bottom),
      titlesOneLine: vis(".ct-offer-title b").every((b) => b.getClientRects().length === 1 && box(b).height < 30),
      head: new Set(vis(".ct-board-head > div").map((e) => Math.round(box(e).height))).size,
      cards: cards.length, cardHeights: new Set(cards.map((c) => Math.round(box(c).height))).size,
      buttonSpots: new Set(cards.map((c) => { const b = box(c.querySelector(".ct-btn")), r = box(c); return `${Math.round(r.right - b.right)},${Math.round(b.top - r.top)},${Math.round(b.width)}`; })).size,
      nameSpots: new Set(cards.map((c) => Math.round(box(c.querySelector("b")).top - box(c).top))).size,
      tagRows: cards.every((c) => { const t = c.querySelector(".ct-skills"); return !t || t.scrollWidth <= t.clientWidth + 1; }),
      pageScroll: document.documentElement.scrollHeight > innerHeight,
    };
  });
  expect(m).toEqual({ offerHeights: 1, goTop: 0, goBottom: 0, titlesOneLine: true, head: 1, cards: m.cards, cardHeights: 1, buttonSpots: 1, nameSpots: 1, tagRows: true, pageScroll: false });
  expect(m.cards).toBeGreaterThan(8);
});

test("a robot's tags that don't fit in a shop card fold into a +N tag that lists them", async ({ page }) => {
  await openBoard(page, ALL_OPEN);
  await page.evaluate(() => { ct.biz.crew.push("dot"); ct.biz.trained.dot = ["packing", "painting", "repair", "fast", "nimble", "steady"]; ct.openBoard(); });
  const more = page.locator("#bizCrew .ct-skill.is-more");
  await expect(more).toHaveCount(1);
  await expect(more).toHaveAttribute("data-tooltip", /^Also: .*Steady$/);
  const rows = await page.locator("#bizCrew .ct-skills").evaluateAll((els) => els.every((t) => t.scrollWidth <= t.clientWidth + 1));
  expect(rows).toBe(true);
});

test("disabled buttons are flat: no gold, no lip", async ({ page }) => {
  await openBoard(page);
  const style = await page.locator("#boardGo").evaluate((b) => { const s = getComputedStyle(b); return { bg: s.backgroundColor, shadow: s.boxShadow }; });
  expect(style.bg).not.toMatch(/242, 194, 48/); // the gold accent
  expect(style.shadow).not.toMatch(/0px 4px 0px/); // the lip
});

test("the lender peeks out beside what you can't afford, after the quarter's crew pay (decision 94)", async ({ page }) => {
  await openBoard(page, ALL_OPEN);
  // $100, crew $15 a shift: $55 left after three shifts of pay. Over that, he peeks.
  const peeks = await page.locator("[data-recruit], [data-buy]").evaluateAll((els) => els.map((b) => {
    const price = +b.textContent.match(/\$(\d+)/)[1];
    return [price, !!b.parentElement.querySelector("[data-lender]")];
  }));
  expect(peeks.length).toBeGreaterThan(0);
  for (const [price, peek] of peeks) expect(peek).toBe(price > 55);
  await expect(page.locator(".ct-lender-peek").first()).toContainText("Need some money?");
});

test("the lender has his own spot by Funds from quarter 1: Borrow opens his slip, and what you owe sits under him (decision 100)", async ({ page }) => {
  await openBoard(page, 0, []);
  // Everything affordable: no peeks, and he's still there.
  await page.evaluate(() => { ct.biz.money = 5000; ct.renderBoard(); });
  await expect(page.locator(".ct-lender-peek")).toHaveCount(0);
  await expect(page.locator("#lenderSpot")).toBeVisible();
  await expect(page.locator("#lenderSpot")).toHaveText("Borrow");
  const headHeight = () => page.locator(".ct-board-head").evaluate((h) => [...h.children].map((c) => Math.round(c.getBoundingClientRect().height)));
  const before = await headHeight();
  expect(new Set(before.slice(0, 3)).size).toBe(1); // name, Funds and reputation one height
  await page.click("#lenderSpot");
  await expect(page.locator("#lenderSlip")).toBeVisible();
  await page.click('[data-loan="0"]');
  // Owing: two lines under him, inside his column, and the header row still lines up.
  const owed = page.locator(".ct-lender-col #bizOwed");
  await expect(owed).toBeVisible();
  const lines = await owed.locator("span").evaluateAll((els) => els.map((e) => [e.textContent, Math.round(e.getBoundingClientRect().top)]));
  expect(lines.map((l) => l[0])).toEqual(["Owe the lender $110", "10% of every contract"]);
  expect(lines[1][1]).toBeGreaterThan(lines[0][1]);
  const after = await headHeight();
  expect(new Set(after.slice(0, 3)).size).toBe(1);
  expect(after[1]).toBeLessThanOrEqual(116);
  // Clicking him twice closes the slip again (the spot isn't bound twice by re-renders).
  await page.evaluate(() => ct.renderBoard());
  await page.click("#lenderSpot");
  await expect(page.locator("#lenderSlip")).toBeVisible();
  await page.click("#lenderSpot");
  await expect(page.locator("#lenderSlip")).toBeHidden();
});

test("loans: his slip, a flat 10% fee, 10% of each contract per loan, three at most, then he won't lend", async ({ page }) => {
  await openBoard(page, ALL_OPEN);
  const broke = () => page.evaluate(() => { ct.biz.money = 30; ct.renderBoard(); });
  await broke();
  await expect(page.locator("#lenderSlip")).toBeHidden();
  await page.locator("[data-lender]").first().click();
  await expect(page.locator("#lenderSlip")).toBeVisible();
  // Mike: no subtitle and no fee sentence, but the 10% line stays.
  await expect(page.locator("#lenderSlip p")).toHaveText(`"I take 10% of every contract you finish until you're paid up."`);
  await expect(page.locator('[data-loan="0"]')).toHaveText("Borrow $100 · pay back $110");
  await expect(page.locator('[data-loan="1"]')).toHaveText("Borrow $250 · pay back $275");
  for (const b of await page.locator("[data-loan]").all()) await expect(b).toHaveClass(/is-gold/);
  await page.click("[data-slip-close]");
  await expect(page.locator("#lenderSlip")).toBeHidden();
  await page.locator("[data-lender]").first().click();
  await page.click('[data-loan="0"]');
  await expect(page.locator("#lenderSlip")).toBeHidden();
  await expect(page.locator("#bizMoney")).toHaveText("$130");
  await expect(page.locator("#bizOwed")).toHaveText("Owe the lender $110 · 10% of every contract");
  await broke();
  await page.locator("[data-lender]").first().click();
  await expect(page.locator("#lenderSlip p")).toContainText("You owe me $110, and I take 10%");
  await page.click('[data-loan="1"]');
  await expect(page.locator("#bizOwed")).toContainText("20%");
  await broke();
  await page.locator("[data-lender]").first().click();
  await page.click('[data-loan="0"]');
  await broke();
  await page.locator("[data-lender]").first().click();
  await expect(page.locator("#lenderSlip p")).toContainText("until you pay up, deadbeat!");
  await expect(page.locator("[data-loan]")).toHaveCount(2);
  for (const b of await page.locator("[data-loan]").all()) await expect(b).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.locator("#lenderSlip")).toBeHidden();
  const [, , side] = await contracts(page).evaluateAll((els) => els.map((e) => e.dataset.contract));
  await page.click(`[data-contract="${side}"]`); // red: no paint machine needed
  await expect(page.locator("#forecast")).toContainText("To the lender (30%)");
  await expect(page.locator("#forecast")).toContainText("Still owed to the lender after");
});

test("recruit a cheap robot and train them in the same visit", async ({ page }) => {
  await openBoard(page, ALL_OPEN);
  const id = await page.locator("[data-recruit]").first().getAttribute("data-recruit");
  await page.click(`[data-recruit="${id}"]`);
  await expect(page.locator("#recruits")).toContainText("Recruited");
  await page.click(`[data-train-open="${id}"]`);
  const train = page.locator(`[data-train^="${id}:"]`).first();
  await expect(train).toBeEnabled();
  const before = await page.evaluate(() => ct.biz.money);
  await train.click();
  expect(await page.evaluate(() => ct.biz.money)).toBe(before - 20);
});

test("a quarter: schedule the crew, a faked model gives instructions, robots ship, contracts pay", async ({ page }) => {
  const errors = await openBoard(page, LONG);
  await pickSide(page);
  await page.click("#boardGo");
  await expect(page.locator("#goalLabel")).toHaveText("Contracts");
  await expect(page.locator("#levelName")).toContainText("Shift 1 of 3");
  await expect(page.locator("#crew")).toContainText("Schedule");
  await page.evaluate(() => {
    const programs = {
      blip: `while (needs("red") > 0) { move("SUPPLY"); pickUp("red"); move("PACK"); putDown(); }`,
      pip: `while (needsAny() > 0) { move("PACK"); if (count("PACK", "red") >= 3) pack("red"); if (boxes("PACK") > 0) { pickUpBox(); move("DOCK"); putDown(); } else wait(1); }`,
    };
    ct.useFakeLlm(async ({ system }) => {
      const id = /You are Blip/.test(system) ? "blip" : "pip";
      return { reply: "On it.", instructions: id === "blip" ? "carry reds to pack" : "pack and ship", problem: "", program: programs[id] };
    });
    ct.hire("blip"); ct.hire("pip");
  });
  await page.evaluate(() => Promise.all([ct.give("blip", "Carry red widgets from the supply to Pack."), ct.give("pip", "Pack red boxes and ship them from the dock.")]));
  await expect.poll(() => page.evaluate(() => ct.game.workers.every((w) => w.ast && !w.compiling))).toBe(true);
  const budget = await page.evaluate(() => ct.biz.money);
  await page.evaluate(() => { ct.begin(); for (let i = 0; i < 240; i++) ct.step(0.5); });
  await expect(page.locator("#endScreen")).toBeVisible();
  const shipped = await page.evaluate(() => ct.quarter.done[0]);
  expect(shipped).toBeGreaterThan(5);
  // Play out the rest of the quarter the same way, then back to the board.
  while (await page.locator('[data-go="next"]').count()) {
    await page.click('[data-go="next"]');
    await page.evaluate(() => { ct.begin(); for (let i = 0; i < 240; i++) ct.step(0.5); });
    await expect(page.locator("#endScreen")).toBeVisible();
  }
  const paid = await page.evaluate(() => ct.quarter.done[0] >= ct.game.order[0].count);
  await page.click('[data-go="board"]');
  await expect(page.locator("#boardTitle")).toHaveText("Quarter 5");
  const after = await page.evaluate(() => ct.biz);
  expect(after.quarters).toBe(4);
  expect(after.wins).toBe(paid ? 1 : 0);
  expect(after.money).toBeLessThan(budget + 1000);
  expect(errors).toEqual([]);
});

test("the end-of-quarter card: a missed contract pays nothing, the shipped one pays", async ({ page }) => {
  await openBoard(page, ALL_OPEN);
  await page.evaluate(() => { ct.biz.money = 500; ct.renderBoard(); });
  await page.click('[data-buy="paint"]');
  const [small, , side] = await contracts(page).evaluateAll((els) => els.map((e) => e.dataset.contract));
  await page.click(`[data-contract="${small}"]`);
  await page.click(`[data-contract="${side}"]`);
  await page.click("#boardGo");
  for (let shift = 1; shift <= 3; shift++) {
    await endShift(page, [999, 1]);
    if (shift < 3) await page.click('[data-go="next"]');
  }
  await expect(page.locator("#endTitle")).toHaveText("Quarter over");
  await expect(page.locator("#endNote")).toHaveText("1 of 2 contracts shipped in full and paid. The other pays nothing.");
  // Money with a sign uses a real minus sign, never a hyphen.
  expect(await page.locator("#endScreen").textContent()).not.toMatch(/-\$/);
  await expect(page.locator(".ct-end-contract.is-done")).toHaveCount(1);
  await expect(page.locator(".ct-end-contract.is-missed")).toHaveCount(1);
  const money = await page.evaluate(() => ct.biz.money);
  await page.click('[data-go="board"]');
  const small$ = await page.evaluate(() => ct.biz);
  expect(small$.wins).toBe(1);
  expect(small$.money).toBeGreaterThan(money);
});

test("a shift card says plainly what has shipped and how many shifts are left; the quarter card adds up all shifts' pay", async ({ page }) => {
  await openBoard(page, LONG);
  await pickSide(page);
  await page.click("#boardGo");
  await page.evaluate(() => { ct.hire("blip"); ct.hire("pip"); });
  await endShift(page, [6]); // 6 of 75 in the first shift
  await expect(page.locator("#endNote")).toContainText("2 shifts left. Your crew");
  await expect(page.locator("#endNote")).not.toContainText("6 of 75"); // the contract row says it
  await expect(page.locator(".ct-end-contract")).toContainText("6 of 75 shipped");
  await expect(page.locator("#endScreen .ct-mascot")).toBeHidden();
  await expect(page.locator("#endNote")).not.toContainText("pace");
  await expect(page.locator("#endStats")).toContainText("Shipped this shift");
  await expect(page.locator("#endStats")).toContainText("Funds");
  await page.click('[data-go="next"]');
  await endShift(page, [12]);
  await page.click('[data-go="next"]');
  await endShift(page, [18]);
  await expect(page.locator("#endStats")).toContainText("Crew pay, all shifts");
  await expect(page.locator("#endStats")).toContainText("$45"); // 3 shifts of $15
});

test("the paper runs one of four photos of you, each with its caption", async ({ page }) => {
  await openBoard(page);
  const seen = {};
  for (let seed = 0; seed < 4; seed++) {
    if (seed) { await page.click("#gameoverMenu"); await page.evaluate(() => ct.license("Clank & Sons", "Mike")); await page.evaluate(() => ct.goLevel(7)); }
    await page.evaluate((seed) => { ct.photoSeed = seed; ct.biz.rep = 0; ct.openBoard(); }, seed);
    await expect(page.locator("#gameoverScreen")).toBeVisible();
    const face = await page.locator("#paperPhoto .ct-owner").evaluate((e) => [...e.classList].find((c) => c.startsWith("is-")));
    seen[face] = await page.locator("#paperCaption").textContent();
  }
  expect(seen).toEqual({
    "is-shocked": "The owner of Clank & Sons, moments after hearing the news.",
    "is-awkward": "The owner of Clank & Sons, reached for comment.",
    "is-bite": "The owner of Clank & Sons, reached for comment.",
    "is-blushing": "The owner of Clank & Sons, reached for comment.",
  });
});

test("on the floor you wear the newspaper photo's hard hat over a robot's face", async ({ page }) => {
  await openBoard(page);
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.evaluate(() => ct.hire("blip"));
  // You're the owner model (a hard hat over the same eyes the robots have), and nobody else is.
  await expect.poll(() => page.evaluate(() => [...ct.scene.factory.bots].map(([id, b]) => [id, b.look === "you"]))).toEqual([["you", true], ["blip", false]]);
});

test("robots put on the shift don't start on top of you or each other, next shift too", async ({ page }) => {
  await openBoard(page, LONG);
  await pickSide(page);
  await page.click("#boardGo");
  await page.evaluate(() => { ct.hire("blip"); ct.hire("pip"); ct.hire("dot"); });
  const gaps = () => page.evaluate(() => {
    const all = [ct.game.player, ...ct.game.workers];
    return Math.min(...all.flatMap((p, i) => all.slice(i + 1).map((q) => Math.hypot(p.x - q.x, p.y - q.y))));
  });
  expect(await gaps()).toBeGreaterThanOrEqual(8.4);
  await endShift(page, [1]);
  await page.click('[data-go="next"]');
  expect(await page.evaluate(() => ct.game.workers.length)).toBe(3);
  expect(await gaps()).toBeGreaterThanOrEqual(8.4);
});

test("Start waits until everyone scheduled is ready, and says who isn't", async ({ page }) => {
  await openBoard(page);
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  const go = page.locator("#goBtn");
  await expect(go).toBeDisabled(); // nobody scheduled
  await page.evaluate(() => {
    ct.useFakeLlm(async () => ({ reply: "On it.", instructions: "ship", problem: "",
      program: `while (needsAny() > 0) { move("SUPPLY"); pickUp("red"); move("PACK"); putDown(); }` }));
    ct.hire("blip"); ct.hire("pip");
  });
  await expect(go).toBeDisabled();
  await expect(go).toHaveAttribute("data-tooltip", /Blip needs instructions, Pip needs instructions/);
  await page.evaluate(() => ct.give("blip", "Carry red widgets from the supply to Pack."));
  await expect(go).toHaveAttribute("data-tooltip", /^Not everyone is ready: Pip needs instructions\.$/);
  await page.evaluate(() => ct.give("pip", "Carry red widgets from the supply to Pack."));
  await expect(go).toBeEnabled();
  await expect(go).toHaveAttribute("data-tooltip", "");
  // Thinking over a message before the shift holds Start too.
  await page.evaluate(() => ct.thinking("pip", 1));
  await expect(go).toBeDisabled();
  await expect(go).toHaveAttribute("data-tooltip", "Waiting for Pip to finish thinking.");
  await page.evaluate(() => ct.thinking("pip", -1));
  await expect(go).toBeEnabled();
  await go.click();
  await expect(page.locator("#levelName")).toContainText("Shift 1 of 1");
});

test("a quarter that ships everything early says so, and the header budget matches the card", async ({ page }) => {
  await openBoard(page, LONG);
  await pickSide(page);
  await page.click("#boardGo");
  await endShift(page); // everything ships in shift 1
  await expect(page.locator("#endTitle")).toHaveText("Quarter over early");
  await expect(page.locator("#endNote")).toContainText("Everything shipped in shift 1 of 3, so the quarter ends early and shifts 2 and 3 are skipped.");
  const budget = await page.locator(".ct-recap b.is-total").textContent();
  await expect(page.locator("#labor")).toHaveText(budget);
  await page.click('[data-go="board"]');
  await expect(page.locator("#bizMoney")).toHaveText(budget);
});

test("a robot with a trait but no skills shows the trait, not 'No skills'", async ({ page }) => {
  await openBoard(page);
  await page.evaluate(() => { ct.biz.trained.blip = ["fast"]; ct.openBoard(); });
  const blip = page.locator("#bizCrew .ct-robot", { hasText: "Blip" });
  await expect(blip).toContainText("Fast");
  await expect(blip).not.toContainText("No skills");
});

test("every reply to you ends in one marker saying what it did to the robot's instructions", async ({ page }) => {
  await openBoard(page);
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  const loop = 'while (needsAny() > 0) { move("SUPPLY"); pickUp("red"); move("PACK"); putDown(); }';
  await page.evaluate((loop) => {
    window.__kind = "talk";
    ct.useFakeLlm(async () => ({ reply: "Sure thing.", kind: window.__kind, summary: window.__kind === "once" ? "drop one red at Pack" : "",
      now: window.__kind === "once" ? 'move("SUPPLY"); pickUp("red"); move("PACK"); putDown();' : "",
      instructions: "Carry red widgets from the supply to Pack.", program: loop, problem: "", onPurpose: false }));
    ct.hire("blip");
  }, loop);
  await page.evaluate(() => ct.give("blip", "Carry red widgets from the supply to Pack."));
  const log = page.locator("#chat .ct-log");
  await expect(log.locator(".ct-effect").last()).toHaveText("New instructions");
  for (const [kind, text] of [["talk", "No change to instructions"], ["once", "One-off: drop one red at Pack"], ["change", "Changed instructions"]]) {
    await page.evaluate(async (k) => { window.__kind = k; await ct.say("blip", "Carry red widgets from the supply to Pack, please."); }, kind);
    await expect(log.locator(".ct-msg.is-them").last().locator(".ct-effect")).toHaveText(text);
  }
  // Every reply has exactly one marker.
  expect(await log.locator(".ct-msg.is-them").evaluateAll((els) => els.map((e) => e.querySelectorAll(".ct-effect").length))).toEqual([1, 1, 1, 1]);
});

test("reading and thinking look the same everywhere: the word, no dots, no speech bubble", async ({ page }) => {
  await openBoard(page);
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.evaluate(() => { ct.hire("blip"); ct.openChat?.("blip"); ct.thinking("blip", 1); ct.step(0); });
  await expect(page.locator(".ct-dots")).toHaveCount(0);
  await expect(page.locator(".ct-bubble")).toHaveCount(0);
  await expect(page.locator(".ct-bot-busy")).toHaveText("thinking");
  // Under the robot's name, clear of the speech bubble and the stations above.
  const [tag, name] = await page.evaluate(() => [".ct-bot-busy", ".ct-bot:not(.is-you) .ct-bot-name"].map((s) => document.querySelector(s).getBoundingClientRect().top));
  expect(tag).toBeGreaterThan(name);
  await expect(page.locator("#crewReady .ct-busy")).toHaveText("thinking");
  await expect(page.locator(".ct-chip .ct-busy").first()).toHaveText("Thinking");
  await expect(page.locator("#chat .is-busyline")).toHaveText("Blip is thinking");
  await page.evaluate(() => { ct.thinking("blip", -1); ct.step(0); });
  await expect(page.locator(".ct-busy")).toHaveCount(0);
});

test("Training: one row per robot with one Train picker that lists what's left and what it adds", async ({ page }) => {
  await openBoard(page, ALL_OPEN);
  await page.evaluate(() => { ct.biz.trained.pip = ["painting"]; ct.openBoard(); }); // Pip: packing + painting
  const pip = page.locator("#bizCrew .ct-robot", { hasText: "Pip" });
  await expect(pip.locator("[data-train]")).toHaveCount(0); // closed until you open it
  await pip.locator("[data-train-open]").click();
  const menu = pip.locator(".ct-train-menu");
  await expect(menu).toBeVisible();
  await expect(menu.locator('[data-train="pip:repair"]')).toContainText("+$25 a shift"); // a third skill jumps a tier
  await expect(menu.locator('[data-train="pip:fast"]')).toContainText("+$5 a shift");
  await expect(menu.locator('[data-train="pip:packing"]')).toHaveCount(0); // already has it
  // Nothing cuts the menu off: every item is the topmost thing at its own center, on screen.
  const hidden = await menu.locator(".ct-train-item").evaluateAll((els) => els.filter((e) => {
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    return y > innerHeight || !e.contains(document.elementFromPoint(x, y));
  }).length);
  expect(hidden).toBe(0);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await pip.locator("[data-train-open]").click();
  const before = await page.evaluate(() => ct.biz.money);
  await page.click('[data-train="pip:fast"]');
  expect(await page.evaluate(() => ct.biz.money)).toBe(before - 20);
  await expect(pip).toContainText("Fast");
  await expect(page.locator(".ct-train-menu")).toHaveCount(0);
});

test("a Train item you can't afford keeps its wage cost and says how much you're short", async ({ page }) => {
  await openBoard(page, ALL_OPEN);
  await page.locator('#bizCrew [data-train-open="pip"]').click(); // open while you can afford it
  await page.evaluate(() => { ct.biz.money = 12; ct.renderBoard(); });
  const fast = page.locator('[data-train="pip:fast"]');
  await expect(fast).toBeDisabled();
  await expect(fast).toContainText("+$5 a shift · $8 short");
});

test("when nothing in a robot's Train list is affordable, the Train button is greyed out with the short note", async ({ page }) => {
  await openBoard(page);
  await page.evaluate(() => { ct.biz.money = 12; ct.openBoard(); });
  const open = page.locator('#bizCrew [data-train-open="pip"]');
  await expect(open).toBeDisabled();
  await expect(open.locator("xpath=..").locator(".ct-short")).toHaveText("$8 short");
});

test("crew cost: the whole crew's shift on the board, this shift's cost by Start (decision 71)", async ({ page }) => {
  await openBoard(page);
  await expect(page.locator("#bizCrewCost")).toHaveText(/^Whole crew \$\d+ a shift$/);
  await page.locator("[data-contract]").first().click();
  await expect(page.locator("#forecast")).not.toContainText("You get");
  await expect(page.locator("#forecast")).not.toContainText("not counted");
  await page.click("#boardGo");
  await expect(page.locator("#shiftCost")).toBeHidden(); // nobody on the shift yet
  await page.evaluate(() => ct.hire("blip"));
  await expect(page.locator("#shiftCost")).toHaveText("This shift $5 · funds after $95 · the last shift"); // board 1 is one shift
  // On a three-shift board, the rest of the quarter.
  await openBoard(page, LONG);
  await pickSide(page);
  await page.click("#boardGo");
  await page.evaluate(() => ct.hire("blip"));
  await expect(page.locator("#shiftCost")).toHaveText("This shift $5 · funds after $95 · covers the rest of the quarter");
  await page.evaluate(() => { ct.quarter.money = 20; ct.hire("pip"); });
  await expect(page.locator("#shiftCost")).toHaveText("This shift $15 · funds after $5 · short for shift 2");
  // On the same row as the names by Start, and "funds after" isn't gold when it's short.
  const [cost, names] = await page.evaluate(() => ["#shiftCost", "#crewReady"].map((q) => document.querySelector(q).getBoundingClientRect()));
  expect(cost.top).toBeLessThan(names.bottom);
  expect(cost.left).toBeGreaterThanOrEqual(names.left);
  expect(await page.locator("#shiftCost b").nth(1).evaluate((b) => getComputedStyle(b).color)).not.toMatch(/242, 194, 48/);
  // The extra line by Start doesn't push the page past the window.
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  expect(await page.locator("#shiftCost").evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight)).toBe(true);
});

test("before a shift the coach doesn't repeat who needs instructions; the chip and status bar say it", async ({ page }) => {
  await openBoard(page);
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.evaluate(() => ct.hire("pip"));
  await expect(page.locator("#crewReady")).toContainText("needs instructions");
  await expect(page.locator("#coach")).not.toContainText("needs instructions");
});

test("everything on the board you can't afford says how much you're short, the same way (Recruit, Buy, Training)", async ({ page }) => {
  await openBoard(page, ALL_OPEN);
  await page.evaluate(() => { ct.biz.money = 12; ct.openBoard(); });
  const checks = await page.evaluate(() => [...document.querySelectorAll("[data-recruit], [data-buy]")].map((b) => {
    const price = +b.textContent.match(/\$(\d+)/)[1];
    return { price, disabled: b.disabled, note: b.parentElement.querySelector(".ct-short")?.textContent ?? null };
  }));
  expect(checks.length).toBeGreaterThan(0);
  for (const c of checks) {
    if (c.price > 12) expect(c).toEqual({ price: c.price, disabled: true, note: `$${c.price - 12} short` });
    else expect(c).toEqual({ price: c.price, disabled: false, note: null });
  }
  await expect(page.locator('#bizCrew [data-train-open="pip"]')).toBeDisabled();
  await expect(page.locator(".ct-train-pick .ct-short").first()).toHaveText("$8 short");
  // One look for the note everywhere: same color and opacity as under Recruit and Buy.
  const look = (sel) => page.locator(sel).first().evaluate((e) => { const st = getComputedStyle(e); let o = 1; for (let n = e; n; n = n.parentElement) o *= +getComputedStyle(n).opacity; return [st.color, st.fontFamily, o]; });
  const recruitLook = await look("[data-recruit] ~ .ct-short-slot .ct-short, [data-buy] ~ .ct-short-slot .ct-short");
  expect(await look(".ct-train-pick .ct-short")).toEqual(recruitLook);
  await page.evaluate(() => { ct.biz.money = 25; ct.openBoard(); });
  await page.locator('#bizCrew [data-train-open="pip"]').click();
  await page.evaluate(() => { ct.biz.money = 12; ct.renderBoard(); });
  expect(await look(".ct-train-item .ct-short")).toEqual(recruitLook);
});

/** The recap's lines as [label, value] pairs. */
const recap = (page) => page.locator(".ct-recap").evaluate((r) => {
  const cells = [...r.children].filter((c) => c.tagName === "SPAN" || c.tagName === "B").map((c) => c.textContent.trim());
  const out = [];
  for (let i = 0; i < cells.length; i += 2) out.push([cells[i], cells[i + 1]]);
  return { lines: out, net: r.querySelector(".ct-recap-net").textContent.trim() };
});

test("the quarter card is a recap: started with, paid, lender, crew, budget now, and the quarter's result (decision 72)", async ({ page }) => {
  await openBoard(page);
  await expect(page.locator("#boardLast")).toBeHidden(); // nothing to recap in quarter 1
  await page.evaluate(() => { ct.borrow(0); ct.renderBoard(); }); // $200, one loan: the lender takes 10%
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.evaluate(() => { ct.hire("blip"); ct.hire("pip"); });
  await endShift(page); // everything ships in shift 1: crew $15, contract $50, lender $5
  await expect(page.locator("#endScreen .ct-mascot")).toBeHidden();
  expect(await recap(page)).toEqual({
    lines: [["Started with", "$200"], ["Contracts paid", "+$50"], ["Lender's cut", "−$5"], ["Crew pay, all shifts", "−$15"], ["Funds now", "$230"],
      ["Still owed to the lender", "$105"]], // $110 with the fee, less the $5 cut
    net: "This quarter +$30",
  });
  await expect(page.locator(".ct-recap-face")).toHaveCount(1);
  await expect(page.locator('[data-go="restart"]')).toHaveCount(0);
  await expect(page.locator('[data-go="board"]')).toHaveText("To the board");
  // It fits the window.
  expect(await page.evaluate(() => { const c = document.querySelector("#endScreen .ct-card-big").getBoundingClientRect(); return c.top >= 0 && c.bottom <= innerHeight; })).toBe(true);
  await page.click('[data-go="board"]');
  await expect(page.locator("#boardLast")).toHaveText("Last quarter: 1 of 1 contract shipped, +$30");
});

test("a losing quarter: no $0 lines, no lender line without a loan, the result in red", async ({ page }) => {
  await openBoard(page, LONG);
  await pickSide(page);
  await page.click("#boardGo");
  await page.evaluate(() => { ct.hire("blip"); ct.hire("pip"); });
  for (let shift = 1; shift <= 3; shift++) {
    await endShift(page, [shift * 2]);
    if (shift < 3) await page.click('[data-go="next"]');
  }
  await expect(page.locator("#endTitle")).toHaveText("Quarter over");
  expect(await recap(page)).toEqual({
    lines: [["Started with", "$100"], ["Crew pay, all shifts", "−$45"], ["Funds now", "$55"]],
    net: "This quarter −$45",
  });
  await expect(page.locator(".ct-recap-net")).toHaveClass(/is-out/);
  await page.click('[data-go="board"]');
  await expect(page.locator("#boardLast")).toHaveText("Last quarter: 0 of 1 contract shipped, −$45");
  await expect(page.locator("#boardLast b")).toHaveClass(/is-out/);
});

test("a new business starts on its license: name it, sign it, and the lender stamps it when you open (decision 74)", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.evaluate(() => ct.goLevel(7));
  await expect(page.locator("#licenseScreen")).toBeVisible();
  await expect(page.locator("#boardScreen")).toBeHidden();
  await expect(page.locator("#licenseScreen")).not.toContainText(/quarter/i); // makes no sense on a license (Mike)
  const first = await page.locator("#licenseName").inputValue();
  expect(first.length).toBeGreaterThan(0); // a name to start from
  await expect(page.locator("#licenseGo")).toBeDisabled();
  await expect(page.locator("#licenseWhy")).toHaveText("Sign your name as the owner first.");
  await page.click("#licenseDice");
  expect(await page.locator("#licenseName").inputValue()).not.toBe(first);
  await page.fill("#licenseName", "Rivet Brothers");
  await page.fill("#licenseOwner", "Mike");
  await expect(page.locator("#licenseGo")).toBeEnabled();
  await expect(page.locator("#licenseStamp")).toHaveCSS("opacity", "0"); // no stamp until you open
  await page.click("#licenseGo");
  await expect(page.locator("#licenseStamp")).toHaveClass(/is-stamped/);
  await expect(page.locator("#boardScreen")).toBeVisible();
  await expect(page.locator("#boardBiz")).toHaveText("Rivet Brothers");
  expect(await page.evaluate(() => [ct.biz.name, ct.biz.owner])).toEqual(["Rivet Brothers", "Mike"]);
  expect(errors).toEqual([]);
});

test("robots are told your name and never to call you boss; their own lines use it too (decision 74)", async ({ page }) => {
  await openBoard(page); // owner "Mike", business "Clank & Sons"
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  const systems = await page.evaluate(async () => {
    const seen = [];
    ct.useFakeLlm(async ({ system }) => { seen.push(system); return { reply: "On it, Mike.", instructions: "carry reds", problem: "", program: 'while (needsAny() > 0) { move("SUPPLY"); pickUp("red"); move("PACK"); putDown(); }' }; });
    ct.hire("blip");
    await ct.give("blip", "Carry red widgets from the supply to Pack.");
    return seen;
  });
  expect(systems.length).toBeGreaterThan(0);
  for (const s of systems) {
    expect(s).toContain("The boss is Mike, who owns Clank & Sons");
    expect(s).toContain('Never call them "boss" out loud');
  }
});

test("out of business: the front page lands on the floor, with the run's numbers beside it (decision 74)", async ({ page }) => {
  await openBoard(page);
  // Reputation gone: no client signs (decision 78).
  await page.evaluate(() => { const b = ct.biz; b.rep = 0; b.loans = [100, 100, 250]; b.money = 2; b.quarters = 4; b.wins = 3; b.taken = 5; b.best = 120; ct.openBoard(); });
  await expect(page.locator("#gameoverScreen")).toBeVisible();
  await expect(page.locator("#boardScreen")).toBeHidden();
  const hl = await page.locator("#paperHeadline").textContent();
  // Three loans out: the lender's headline fits too.
  expect(['Clank & Sons Ships Its Last Box (It Was Empty)', 'Robots of Clank & Sons Finally Given Clear Instructions: “Leave”', 'Lender Collects His 10% of Clank & Sons: $0',
    'Clank & Sons Paint Machine Outlasts Clank & Sons']).toContain(hl);
  // Said in terms of reputation, not money (decision 76).
  await expect(page.locator("#gameoverWhy")).toHaveText("The name Clank & Sons is mud. No client in the Widget District will sign another contract with it.");
  await expect(page.locator("#gameoverStats")).toContainText("Contracts shipped3 of 5");
  await expect(page.locator("#gameoverStats")).toContainText("Owed the lender$450");
  for (const row of ["Total revenue", "Total costs", "Funds left"]) await expect(page.locator("#gameoverStats")).toContainText(row);
  // The photo is you, the same hard-hat head as on the floor, caught shocked, with the caption under it.
  await expect(page.locator("#paperPhoto .ct-owner .dome")).toHaveCount(1);
  await expect(page.locator("#paperCaption")).toHaveText(/^The owner of Clank & Sons, (moments after hearing the news|reached for comment)\.$/);
  // The paper and the panel fit the window, once they've landed.
  await page.evaluate(() => Promise.all([document.fonts.ready, ...document.getAnimations().map((a) => a.finished)]));
  const fits = await page.evaluate(() => ["#gameoverPaper", ".ct-gameover-panel"].every((q) => { const r = document.querySelector(q).getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }));
  expect(fits).toBe(true);
  // A new run starts on a fresh license (once the tutorial has been seen; menu.spec has the first time).
  await page.evaluate(() => localStorage.setItem("clanker-tycoon:tutorial-seen", "1"));
  await page.click("#gameoverNew");
  await expect(page.locator("#licenseScreen")).toBeVisible();
  expect(await page.evaluate(() => [ct.biz.quarters, ct.biz.owner])).toEqual([0, ""]);
});

test("Pam's review of the license: long names fit, the lender waits for the stamp, the floor behind is quiet (decision 74)", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => ct.goLevel(7));
  await expect(page.locator("#licenseLender")).toHaveText('"Sign at the bottom."');
  for (const sel of ["#pauseBtn", "#clock", "#coach"]) await expect(page.locator(sel)).toBeHidden();
  await page.fill("#licenseName", "W".repeat(28));
  await page.fill("#licenseOwner", "W".repeat(20));
  await page.evaluate(() => document.fonts.ready);
  for (const sel of ["#licenseName", "#licenseOwner"]) {
    const fits = await page.locator(sel).evaluate((el) => {
      const c = document.createElement("canvas").getContext("2d"), cs = getComputedStyle(el);
      c.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      return c.measureText(el.value).width <= el.clientWidth;
    });
    expect(fits, sel).toBe(true);
  }
  await page.click("#licenseGo");
  await expect(page.locator("#licenseLender")).toHaveText(`"Lovely name. I'll remember it."`);
  await expect(page.locator("#boardScreen")).toBeVisible();
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await expect(page.locator("#pauseBtn")).toBeVisible(); // the HUD comes back with the floor
});

test("Pam's review of the front page: a long name fits the paper, curly quotes, a zero case, a quiet floor (decision 74)", async ({ page }) => {
  await openBoard(page);
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.evaluate(() => { ct.hire("blip"); });
  // Broke before anything shipped, with the longest name the license allows.
  await page.evaluate(() => { const b = ct.biz; b.name = "Cogsworth Shipping & Sprocket"; b.rep = 0; b.loans = [100, 100, 250]; b.money = 0; b.quarters = 0; b.wins = 0; b.taken = 0; b.best = null; ct.openBoard(); });
  await expect(page.locator("#paperColumn")).toHaveText("Cogsworth Shipping & Sprocket never shipped a contract. Robots on the floor declined to comment, as commenting was not part of their instructions.");
  await expect(page.locator("#paperHeadline")).not.toContainText('"');
  const fits = await page.evaluate(() => { const h = document.querySelector("#paperHeadline"), p = document.querySelector("#gameoverPaper"); return h.scrollWidth <= h.clientWidth + 1 && p.scrollHeight <= p.clientHeight + 1; });
  expect(fits).toBe(true);
  for (const sel of ["#pauseBtn", "#clock", "#coach", "#crewReady"]) await expect(page.locator(sel)).toBeHidden();
  await expect(page.locator("#gameoverStats")).not.toContainText("Best quarter"); // no quarter finished
  await expect(page.locator("#gameoverStats")).toContainText("Contracts shippedNone");
});

test("reputation on the board: pips under Funds, struck full numbers with the hover lines, the gain on each card (decisions 78, 79)", async ({ page }) => {
  await openBoard(page, 1); // board 2: Small and Large
  await expect(page.locator("#bizRep .ct-rep-text")).toHaveText("3 of 3 · offers at 100%");
  // Green at full reputation (Mike), gold once it drops.
  await expect(page.locator("#bizRep")).toHaveClass(/is-full/);
  expect(await page.locator("#bizRep .ct-pie circle.full").first().evaluate((c) => getComputedStyle(c).fill)).toBe("rgb(12, 116, 67)");
  await expect(page.locator(".ct-struck")).toHaveCount(0); // nothing is lowered at full reputation
  await expect(page.locator("#missLine")).toHaveText("Miss any contract: −1 reputation");
  const gains = await page.locator("[data-contract] .ct-rep-gain").allTextContents();
  expect(gains).toEqual(["Ship it: +⅓ reputation", "Ship it: +⅔ reputation"]);
  await page.evaluate(() => { ct.biz.rep = 7; ct.openBoard(); });
  await expect(page.locator("#bizRep .ct-rep-text")).toHaveText("2⅓ of 3 · offers at 80%");
  await expect(page.locator("#bizRep")).not.toHaveClass(/is-full/);
  const large = page.locator("[data-contract]").nth(1);
  const tips = await large.locator(".ct-struck").evaluateAll((els) => els.map((e) => [e.textContent, e.dataset.tooltip]));
  expect(tips).toEqual([
    ["8", "Clients ask for 80% of the boxes while Clank & Sons' reputation is questionable. Restore reputation for the full 8."],
    ["$100", "Clients pay 80% while Clank & Sons' reputation is questionable. Restore reputation for the full $100."],
  ]);
  await expect(large.locator(".ct-size-count")).toContainText("6 boxes");
  await expect(page.locator("#bizRep")).not.toHaveClass(/is-danger/);
  // At one pip: red, and a warning by name.
  await page.evaluate(() => { ct.biz.rep = 4; ct.openBoard(); });
  await expect(page.locator("#bizRep")).not.toHaveClass(/is-danger/); // 1⅓: a miss leaves ⅓, still in business
  await page.evaluate(() => { ct.biz.rep = 3; ct.openBoard(); });
  await expect(page.locator("#bizRep")).toHaveClass(/is-danger/);
  await expect(page.locator("#bizRep")).toContainText("One more missed contract and the name Clank & Sons is mud.");
  await expect(page.locator("#bizRep .ct-rep-text")).toHaveText("1 of 3 · offers at 60%");
  // Under one pip: still offered contracts, worse ones (decision 84).
  await page.evaluate(() => { ct.biz.rep = 1; ct.openBoard(); });
  await expect(page.locator("#boardScreen")).toBeVisible();
  await expect(page.locator("#bizRep .ct-rep-text")).toHaveText("⅓ of 3 · offers at 40%");
  await expect(page.locator("#bizRep")).toHaveClass(/is-danger/);
});

test("the recap stamps each contract and moves reputation; at zero the front page says why (decisions 78, 80)", async ({ page }) => {
  await openBoard(page);
  await page.evaluate(() => { ct.biz.rep = 4; ct.biz.quarters = 3; ct.biz.money = 500; ct.openBoard(); });
  await page.click('[data-buy="paint"]');
  const ids = await page.locator("[data-contract]").evaluateAll((els) => els.map((e) => e.dataset.contract));
  await page.click(`[data-contract="${ids[1]}"]`); await page.click(`[data-contract="${ids[2]}"]`);
  await page.click("#boardGo");
  for (let s = 1; s <= 3; s++) { await endShift(page, [999, 0]); if (s < 3) await page.click('[data-go="next"]'); }
  await expect(page.locator(".ct-stamp")).toHaveText(["Shipped +⅔", "Missed −1"]);
  // They land like the license's stamp, one after another (Mike).
  const anim = await page.locator(".ct-stamp").evaluateAll((els) => els.map((e) => { const cs = getComputedStyle(e); return [cs.animationName, cs.animationDelay]; }));
  expect(anim).toEqual([["thunkIn", "0.45s"], ["thunkIn", "0.9s"]]);
  await expect(page.locator(".ct-recap-rep .ct-pie")).toHaveCount(6); // before → after
  await expect(page.locator(".ct-recap-next")).toHaveText("Next quarter: offers at 60% of size and pay"); // 4 + 2 − 3 = 3: one pip
  await page.click('[data-go="board"]');
  expect(await page.evaluate(() => ct.biz.rep)).toBe(3);
  // One more miss: reputation gone, and the front page says so.
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  for (let s = 1; s <= 3; s++) { await endShift(page, [0]); if (s < 3) await page.click('[data-go="next"]'); }
  await expect(page.locator(".ct-recap-next")).toHaveText("No client will sign with Clank & Sons again.");
  await page.click('[data-go="board"]');
  await expect(page.locator("#gameoverScreen")).toBeVisible();
  await expect(page.locator("#gameoverWhy")).toContainText("is mud");
});

test("short before a shift, the lender leans in by Start: same loans, never while a shift runs (Mike, 2026-12-23)", async ({ page }) => {
  const errors = await openBoard(page, LONG);
  await pickSide(page);
  await page.click("#boardGo");
  const lean = page.locator("#crewReady [data-lender]");
  await page.evaluate(() => { ct.hire("blip"); ct.hire("pip"); });
  await expect(lean).toHaveCount(0); // you can pay them: no lender
  await endShift(page, [2]);
  await page.click('[data-go="next"]');
  await page.evaluate(() => { ct.quarter.money = 8; });
  await expect(page.locator("#crewReady")).toContainText("This crew costs $15 and you have $8. Take someone off the shift to start.");
  await expect(lean).toHaveText("Need some money?");
  await expect(page.locator("#goBtn")).toBeDisabled();
  await lean.click();
  const slip = page.locator("#lenderSlip");
  await expect(slip).toBeVisible();
  const box = await slip.boundingBox();
  expect(box.x >= 0 && box.y >= 0 && box.x + box.width <= 1440 && box.y + box.height <= 900).toBe(true);
  await page.click("[data-slip-close]");
  await expect(slip).toBeHidden();
  await lean.click();
  await page.click('[data-loan="0"]');
  await expect(slip).toBeHidden();
  await expect(lean).toHaveCount(0);
  await expect(page.locator("#labor")).toHaveText("$108");
  expect(await page.evaluate(() => ct.biz.loans)).toEqual([110]);
  // Leave and Continue: the loan and the money are on file.
  await page.click("#pauseBtn");
  await page.click("#menuBtn");
  await page.click('[data-menu="continue"]');
  await expect(page.locator("#labor")).toHaveText("$108");
  // While the shift runs there's no lender, however broke you are.
  await page.evaluate(() => { ct.begin(); ct.quarter.money = 0; ct.step(0); });
  await expect(page.locator("[data-lender]:visible")).toHaveCount(0);
  await expect(slip).toBeHidden();
  await page.evaluate(() => { ct.quarter.money = 93; });
  await endShift(page, [4]);
  await page.click('[data-go="next"]');
  await endShift(page); // ships: the loan has its own line and isn't part of the result
  const { lines, net } = await recap(page);
  expect(lines.map((l) => l[0])).toEqual(["Started with", "Borrowed", "Contracts paid", "Lender's cut", "Crew pay, all shifts", "Funds now", "Still owed to the lender"]);
  expect(lines[1][1]).toBe("+$100");
  const n = (s) => +s.replace("−", "-").replace(/[^-\d]/g, "");
  expect(lines.slice(0, 5).reduce((a, l) => a + n(l[1]), 0)).toBe(n(lines[5][1])); // it adds up
  expect(n(net)).toBe(n(lines[2][1]) + n(lines[3][1]) + n(lines[4][1]));
  expect(errors).toEqual([]);
});

test("the lender by Start keeps the plan bar one 56px row, and his slip clear of the crew panel (Pam)", async ({ page }) => {
  test.setTimeout(90_000);
  for (const [width, height] of [[1440, 900], [1200, 720]]) {
    await page.setViewportSize({ width, height });
    for (const id of ["plan-short", "plan-alone", "plan-short-slip", "plan-short-max"]) {
      await page.goto(`/index.html?case=${id}`);
      await expect(page.locator(`body[data-case="${id}"]`)).toBeAttached();
      await expect(page.locator("#crewReady [data-lender]")).toBeVisible();
      // The widest it gets: a big crew's pay, in three digits.
      if (id === "plan-short") await page.locator("#crewReady .ct-planbar-note").evaluate((e) => { e.innerHTML = e.innerHTML.replace("$30", "$130").replace("$25", "$125"); });
      const m = await page.evaluate(() => {
        const box = (q) => document.querySelector(q).getBoundingClientRect();
        const slip = box("#lenderSlip"), face = box("#crewReady [data-lender] img"), s = document.querySelector("#lenderSlip");
        return { bar: box(".ct-planbar").height, note: box("#crewReady .ct-planbar-note").height, right: box("#crewReady").right, barRight: box(".ct-planbar").right,
          open: !s.hidden, slipRight: slip.right, gap: face.top - slip.bottom, top: slip.top, tail: slip.left + 2 + parseFloat(s.style.getPropertyValue("--tail")) + 9 - (face.left + face.width / 2) };
      });
      const at = `${id} at ${width}`;
      expect(Math.round(m.bar), at).toBe(56);
      expect(m.note, at).toBeLessThan(46); // two lines
      expect(m.right, at).toBeLessThanOrEqual(m.barRight + 0.5);
      expect(m.open, at).toBe(/slip|max/.test(id));
      if (!m.open) continue;
      expect(m.slipRight, at).toBeLessThanOrEqual(m.barRight + 0.5);
      expect(Math.round(m.gap), at).toBe(14);
      expect(m.top, at).toBeGreaterThanOrEqual(8);
      expect(Math.abs(m.tail), at).toBeLessThan(4);
    }
  }
});

test("too broke to pay anyone: the lender leans in there too, and at three loans he refuses", async ({ page }) => {
  await openBoard(page);
  await page.evaluate(() => { ct.biz.loans = [110, 110, 275]; });
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.evaluate(() => { ct.quarter.money = 2; });
  await page.locator("#crewReady [data-lender]").click();
  await expect(page.locator("#lenderSlip p")).toContainText("until you pay up, deadbeat!");
  for (const b of await page.locator("[data-loan]").all()) await expect(b).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(page.locator("#lenderSlip")).toBeHidden();
  await expect(page.locator("#goBtn")).toBeEnabled(); // working it alone is still there
});

test("too broke for any robot: Start lets you work the shift alone (being broke turns into misses)", async ({ page }) => {
  await openBoard(page);
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await expect(page.locator("#goBtn")).toBeDisabled(); // you can afford a crew: schedule one
  await page.evaluate(() => { ct.quarter.money = 2; ct.step(0); });
  await expect(page.locator("#goBtn")).toBeEnabled();
  await expect(page.locator("#crewReady")).toHaveText("Even Blip costs $5, and you have $2. Press Start to work alone.Need some money?");
  // Funds are prominent on the floor in a quarter (Mike): the big display face, not the small mono line.
  expect(parseFloat(await page.locator("#labor").evaluate((e) => getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(22);
  // Each robot you can't afford says how much you're short, like Recruit, Train and Buy.
  const blip = page.locator('[data-hire="blip"]');
  await expect(blip).toBeDisabled();
  await expect(blip.locator("xpath=..").locator(".ct-short")).toHaveText("$3 short");
});

test("struck box counts are as big as the counts beside them (Pam)", async ({ page }) => {
  await openBoard(page);
  await page.evaluate(() => { ct.biz.rep = 7; ct.openBoard(); });
  const [now, struck] = await page.locator("[data-contract] .ct-size-count").first().evaluate((el) => [getComputedStyle(el).fontSize, getComputedStyle(el.querySelector(".ct-struck")).fontSize]);
  expect(struck).toBe(now);
});

test("money is green, costs and losses red, everywhere (Mike, decision 82)", async ({ page }) => {
  const GREEN = "rgb(12, 116, 67)", RED = "rgb(192, 44, 39)";
  const color = (sel) => page.locator(sel).first().evaluate((e) => getComputedStyle(e).color);
  await openBoard(page, LONG);
  expect(await color("#bizMoney")).toBe(GREEN); // Funds on the board
  expect(await color("#bizCrewCost .ct-loss")).toBe(RED); // what the crew costs
  expect(await color("[data-contract]:enabled .ct-offer-pay")).toBe(GREEN); // contract pay
  await pickSide(page);
  await page.click("#boardGo");
  expect(await color("#labor")).toBe(GREEN); // Funds on the floor
  await page.evaluate(() => ct.hire("blip"));
  expect(await color("#shiftCost b")).toBe(RED); // this shift's crew pay
  expect(await color("#shiftCost b:nth-of-type(2)")).toBe(GREEN); // funds after
  await endShift(page, [3]);
  expect(await color(".ct-stat-value.ct-loss")).toBe(RED); // crew pay this shift
  expect(await color(".ct-stat-value.ct-gain")).toBe(GREEN); // funds
  await page.evaluate(() => { ct.biz.rep = 0; ct.openBoard(); });
  expect(await page.locator("#gameoverStats b").evaluateAll((els) => els.map((e) => [e.previousElementSibling.textContent, getComputedStyle(e).color])))
    .toEqual(expect.arrayContaining([["Total revenue", GREEN], ["Total costs", RED], ["Funds left", GREEN]]));
});

test("the next quarter's chat divider says New quarter, not Shift 1, again", async ({ page }) => {
  await openBoard(page);
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.evaluate(() => ct.hire("blip"));
  await endShift(page);
  await page.click('[data-go="board"]');
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  const dividers = await page.evaluate(() => ct.game.workers[0].log.filter((l) => l.kind === "divider" || l[2] === "divider").map((l) => l.text ?? l[1]));
  expect(dividers.join("|")).not.toContain("again");
  expect(dividers.at(-1)).toBe("New quarter");
});

test("a crew carried into a quarter its instructions don't fit needs new ones: red chip, Start waits, they say why (Pam)", async ({ page }) => {
  await openBoard(page, 1, ["pip"]); // board 2: red
  await page.evaluate(() => ct.useFakeLlm(async ({ prompt }) => /A new quarter has started/.test(prompt)
    ? { problem: "My instructions say red, but this quarter's contracts want green." }
    : { reply: "On it.", instructions: "pack red and ship", problem: "",
      program: `while (needsAny() > 0) { move("PACK"); if (count("PACK", "red") >= 3) pack("red"); if (boxes("PACK") > 0) { pickUpBox(); move("DOCK"); putDown(); } else wait(1); }` }));
  await page.locator("[data-contract]").first().click();
  await page.click("#boardGo");
  await page.evaluate(() => { ct.hire("pip"); return ct.give("pip", "Pack red boxes and ship them."); });
  await endShift(page);
  await page.click('[data-go="board"]');
  // Board 3: only the green contract.
  await page.evaluate(() => { ct.biz.money = 500; ct.renderBoard(); });
  await page.click('[data-buy="paint"]');
  await page.click('[data-contract$="-s"]');
  await page.click("#boardGo");
  const chip = page.locator('#crew [data-open="pip"] .ct-chip');
  await expect(chip).toHaveText("Needs new instructions");
  await expect(chip).toHaveClass(/is-bad/);
  await expect(page.locator("#goBtn")).toBeDisabled();
  await expect(page.locator("#goBtn")).toHaveAttribute("data-tooltip", /Pip needs new instructions/);
  await expect(page.locator("#coach")).toContainText("Pip's instructions don't fit this quarter's contracts; their chat says why. Give them new ones, or take Pip off shift.");
  await expect.poll(() => page.evaluate(() => ct.game.workers[0].log.filter((l) => l.kind === "problem").map((l) => l.text))).toEqual(["My instructions say red, but this quarter's contracts want green."]);
  // What you say next becomes their new instructions.
  await page.evaluate(() => ct.useFakeLlm(async () => ({ reply: "On it.", instructions: "pack green", problem: "",
    program: `while (needsAny() > 0) { move("PACK"); if (count("PACK", "green") >= 3) pack("green"); if (boxes("PACK") > 0) { pickUpBox(); move("DOCK"); putDown(); } else wait(1); }` })));
  await page.evaluate(() => ct.give("pip", "Pack green boxes and ship them."));
  await expect(chip).toHaveText("Ready");
});

test("mid-shift, chips say what a worker waits for, and Line stopped when the floor jams, never Working (Pam)", async ({ page }) => {
  await openBoard(page, LONG, ["blip"]);
  await pickSide(page);
  await page.click("#boardGo");
  await page.evaluate(() => {
    ct.useFakeLlm(async () => ({ reply: "On it.", instructions: "carry reds to pack", problem: "", program: `while (true) { move("SUPPLY"); pickUp("red"); move("PACK"); putDown(); }` }));
    ct.hire("blip");
    return ct.give("blip", "Carry red widgets from the supply to Pack.");
  });
  await page.evaluate(() => { ct.begin(); const P = ct.game.stations.PACK; while (P.length < 6) P.push({ id: 9000 + P.length, kind: "widget", color: "red" }); });
  const chip = page.locator('#crew [data-open="blip"] .ct-chip');
  await expect.poll(async () => { await page.evaluate(() => ct.step(0.5)); return chip.textContent(); }).toBe("Waiting for room");
  await expect(chip).toHaveClass(/is-need/);
  // One tag at a time under the robot: while it waits, a "can't" line doesn't show (Pam).
  expect(await page.evaluate(() => { const bot = document.querySelector(".ct-wait").closest(".ct-bot"); const o = document.createElement("div"); o.className = "ct-oops"; o.textContent = "can't: my hands are full (holding a red widget)"; bot.append(o); const d = getComputedStyle(o).display; o.remove(); return d; })).toBe("none");
  // Readable on the selected row: at least 4.5:1 against it.
  await page.click('#crew [data-open="blip"]');
  await page.waitForTimeout(100);
  const contrast = await page.evaluate(() => {
    const el = document.querySelector('#crew [data-open="blip"] .ct-chip');
    const rgb = (c) => c.match(/\d+/g).slice(0, 3).map(Number);
    const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const fg = getComputedStyle(el).color, bg = getComputedStyle(el.closest(".ct-convo")).backgroundColor;
    const a = lum(rgb(fg)), b = lum(rgb(bg));
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
  expect(contrast).toBeGreaterThanOrEqual(4.5);
  await page.evaluate(() => { while (!ct.game.stalled) ct.step(0.25); });
  await expect(chip).toHaveText("Line stopped");
  await expect(chip).toHaveClass(/is-bad/);
  await expect(page.locator("#crew .ct-chip", { hasText: "Working" })).toHaveCount(0);
});

test("the chat header fits: the name never wraps and Take off shift stays inside the panel, at 1440 and 1280 (Pam)", async ({ page }) => {
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await openBoard(page, LONG, ["gary", "doris", "blip"]);
    await page.evaluate(() => { ct.biz.trained.gary = ["nimble", "steady"]; ct.openBoard(); });
    await pickSide(page);
    await page.click("#boardGo");
    for (const id of ["gary", "doris", "blip"]) {
      await page.evaluate((id) => ct.hire(id), id);
      await page.click(`#crew [data-open="${id}"]`);
      const m = await page.evaluate(() => {
        const head = document.querySelector(".ct-chat-head"), panel = head.closest(".ct-chat"), btn = head.querySelector("[data-fire]"), name = head.querySelector(".ct-chat-who b");
        const lh = parseFloat(getComputedStyle(name).lineHeight) || 20;
        // The test fonts are narrower than the real ones, so check the rules too, not only the boxes.
        return { inside: btn.getBoundingClientRect().right <= panel.getBoundingClientRect().right - 4, oneLine: name.getBoundingClientRect().height < lh * 1.5,
          nameNowrap: getComputedStyle(name).whiteSpace, buttonShrinks: getComputedStyle(btn).flexShrink };
      });
      expect(m, `${id} at ${width}`).toEqual({ inside: true, oneLine: true, nameNowrap: "nowrap", buttonShrinks: "0" });
    }
  }
});

test("a long conversation scrolls inside the chat and never squashes the crew list (Mike)", async ({ page }) => {
  for (const [width, height] of [[1440, 900], [2560, 1300]]) {
    await page.setViewportSize({ width, height });
    await openBoard(page, LONG, ["gary", "blip"]);
    await pickSide(page);
    await page.click("#boardGo");
    await page.evaluate(() => {
      ct.hire("gary"); ct.hire("blip");
      const w = ct.game.workers[0];
      w.log ??= [];
      for (let i = 0; i < 40; i++) w.log.push({ who: i % 2 ? "them" : "you", text: `Line ${i}: if there are no boxes, still check for the other stuff, and keep the box and pack checks going.`, kind: "" });
    });
    await page.click('#crew [data-open="blip"]');
    await page.click('#crew [data-open="gary"]');
    await expect.poll(() => page.evaluate(() => document.querySelectorAll("#chat .ct-msg").length)).toBeGreaterThanOrEqual(40);
    const m = await page.evaluate(() => {
      const crew = document.querySelector("#crew").getBoundingClientRect();
      const rows = [...document.querySelectorAll("#crew .ct-convo")].map((r) => r.getBoundingClientRect());
      const log = document.querySelector("#chat .ct-log");
      return { rowsShow: rows.every((r) => r.bottom <= crew.bottom + 0.5), logScrolls: log.scrollHeight > log.clientHeight, pageScrolls: document.documentElement.scrollHeight > innerHeight };
    });
    expect(m, `at ${width}`).toEqual({ rowsShow: true, logScrolls: true, pageScrolls: false });
  }
});

test("boards 1 and 2 keep the contract card's usual width, with side contracts shuttered beside it at the same height (Mike, canvas 2026-12-04)", async ({ page }) => {
  await openBoard(page);
  const sizeOf = () => page.evaluate(() => {
    const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
    return { card: box("#offers > .ct-offer"), shutter: box("#offers > [data-side-shutter]"), cols: getComputedStyle(document.querySelector("#offers")).gridTemplateColumns.split(" ").length };
  });
  const sizes = [];
  for (const q of [0, 1, 2]) {
    await page.evaluate((q) => { ct.biz.quarters = q; ct.biz.money = 300; ct.openBoard(); }, q);
    sizes.push(await sizeOf());
  }
  const [b1, b2, b3] = sizes;
  expect(b3.shutter).toBeNull(); // board 3 has its side contract
  for (const b of [b1, b2]) {
    expect(b.cols).toBe(2);
    expect(b.card.w).toBe(b3.card.w);
    expect(b.shutter.h).toBe(b.card.h);
  }
  await page.evaluate(() => { ct.biz.quarters = 0; ct.openBoard(); });
  const shutter = page.locator("#offers [data-side-shutter]");
  await expect(shutter.locator("b")).toHaveText("Side contracts");
  await expect(shutter.locator(".ct-opens")).toHaveText("Opens quarter 3");
  await expect(shutter.locator("p")).toHaveText("The other clients are still checking your reputation.");
  // Board 1's one size sits where the pair's Small does, at the same width.
  const take = await page.locator("#offers [data-contract]").boundingBox();
  await page.evaluate(() => { ct.biz.quarters = 1; ct.openBoard(); });
  const small = await page.locator("#offers [data-contract]").first().boundingBox();
  expect(Math.round(take.width)).toBe(Math.round(small.width));
});
