// Carried-over instructions that don't fit a new quarter's contracts (Pam, from Darby's playtest,
// 2026-12-04): a red-only crew in a green quarter needs new instructions; a red packer kept on for
// a red side contract is fine.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as B from "../src/business.js";
import { fitsContracts } from "../src/dryrun.js";
import { parseProgram } from "../src/lang.js";
import { placeLeftovers } from "../src/floor.js";
import { LEVELS } from "../src/levels.js";

const BASE = LEVELS.find((l) => l.business);
const bot = (id, skills) => ({ id, name: id, skills, attributes: [], wage: 5 });
const PACKER = [bot("pip", ["packing"]), `while (needsAny() > 0) { move("PACK"); if (count("PACK", "red") >= 3) pack("red"); if (boxes("PACK") > 0) { pickUpBox(); move("DOCK"); putDown(); } else wait(1); }`, "Pack red boxes and ship them."];
const HAULER = [bot("dot", []), `while (needsAny() > 0) { move("SUPPLY"); pickUp("red"); move("PACK"); putDown(); }`, "Carry red widgets from the supply to Pack."];
const PAINTER = [bot("nib", ["painting"]), `while (needsAny() > 0) { move("SUPPLY"); pickUp("red"); move("PAINT"); paint("green"); move("PACK"); putDown(); }`, "Paint red widgets green and bring them to Pack."];

/** Board 3 (green, with a red side contract), with a paint machine on the floor. */
function quarter(pick) {
  const biz = { ...B.newBusiness(), quarters: 2, money: 999 };
  B.buy(biz, "paint"); placeLeftovers(biz.floor);
  const offers = B.board(biz);
  return B.quarterLevel(BASE, biz, offers.filter((c) => pick.includes(c.size)));
}
const fits = (L, [h, src, words]) => fitsContracts(L, h, [h], parseProgram(src), words);

test("a red-only crew doesn't fit a green-only quarter", () => {
  const L = quarter(["small"]);
  for (const w of [PACKER, HAULER]) {
    const r = fits(L, w);
    assert.equal(r.ok, false, w[0].id);
    assert.match(r.why, /6 green boxes/);
  }
  assert.equal(fits(L, PAINTER).ok, true, "painting green moves the contract forward");
});

test("a red crew kept on for a red side contract fits", () => {
  const L = quarter(["small", "side"]);
  assert.equal(fits(L, PACKER).ok, true);
  assert.equal(fits(L, HAULER).ok, true);
});

test("a red crew fits a red quarter", () => {
  const biz = { ...B.newBusiness(), quarters: 1 };
  const L = B.quarterLevel(BASE, biz, B.board(biz).slice(0, 1));
  assert.equal(fits(L, PACKER).ok, true);
  assert.equal(fits(L, HAULER).ok, true);
});

test("a jammed floor says so: stalled until the next progress", async () => {
  const { newGame, step, setProgram, RULES } = await import("../src/sim.js");
  const biz = { ...B.newBusiness(), quarters: 1 };
  const L = B.quarterLevel(BASE, biz, B.board(biz).slice(0, 1));
  const g = newGame(L, [bot("dot", [])], 1);
  setProgram(g, g.workers[0], parseProgram(`move("DOCK"); while (true) wait(1);`));
  while (g.t < RULES.stallAfter + 1) { step(g, 1 / 20); g.events.length = 0; }
  assert.equal(g.stalled, true);
});
