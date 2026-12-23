// Your business (docs/progression-design.md, docs/decisions.md #53, #54, #56, #58): the contract
// loop, on level 6's floor. Between quarters you're at the board: pick the contracts you'll take
// this quarter, recruit, train and buy machines. Every contract you take is due at the end of the
// quarter, and no two ask for the same color, so a shipped box only ever counts for one contract
// (Mike: "The fewer decisions that workers have to make ... the better right now"). The quarter
// plays as in quarter.js, with the contracts' orders together as the quota and all your money as
// the budget. At the end, each contract that shipped in full pays (part of it goes to the lender if
// you've borrowed); money carries over.
//
// Like a roguelike, each visit offers a few choices rather than everything: three contracts (a
// small and a large one of the same color, and a side contract of another color), three robots to
// recruit and three machines. The boards are written by hand; numbers from tools/balance.mjs.

import { wageOf } from "./wages.js";
import { WORDS } from "./words.js";
import { REP, scaleOffer, afterQuarter, ruined } from "./reputation.js";
import { newFloor, addToStorage, positionsOf } from "./floor.js";

/** What you start with, free (decision #61: no investor). */
export const START_MONEY = 100;

/**
 * The dollar-eyed robot is a lender (decisions #61, #64). Borrow at the board. A loan costs a flat
 * 10% fee: borrow $100 and you owe $110 (Mike, 2026-11-19). Each loan takes 10% of every contract
 * you finish until it's paid back, fee included, so two loans take 20%. `biz.loans` is what's
 * still owed on each.
 */
export const LENDER = { share: 0.1, fee: 0.1, amounts: [100, 250], max: 3 }; // at most 3 loans at once

/** What you pay back on a loan of `amount`: the amount plus the flat fee. */
export const payBackOf = (amount) => Math.round(amount * (1 + LENDER.fee));

/** Take a loan: the money now, and one more loan taking its share until it's paid, fee and all. */
export function borrow(biz, i) {
  const amount = LENDER.amounts[i];
  if (!amount || biz.loans.length >= LENDER.max) return false;
  biz.money += amount;
  biz.loans.push(payBackOf(amount));
  return true;
}

/**
 * The same loan between shifts of a quarter, before Start (Mike, 2026-12-23): the money goes to the
 * quarter's funds too, which crew pay comes out of. `quarter.borrowed` keeps it apart from what you
 * started the quarter with, so a loan never counts as the quarter's earnings.
 */
export function borrowForShift(biz, level, quarter, i) {
  if (!borrow(biz, i)) return false;
  const amount = LENDER.amounts[i];
  level.quarter.budget += amount;
  quarter.money += amount;
  quarter.borrowed = (quarter.borrowed ?? 0) + amount;
  return true;
}
export const debtOf = (biz) => biz.loans.reduce((a, l) => a + l, 0);
/** The share of each contract going to the lender now: 10% per loan. */
export const shareOf = (biz) => biz.loans.length * LENDER.share;

/** What each loan takes out of one contract's pay; `loans` is what's owed on each, updated. */
function repay(loans, pay) {
  let cut = 0;
  loans.forEach((owe, i) => { const c = Math.min(owe, Math.round(pay * LENDER.share)); loans[i] -= c; cut += c; });
  return cut;
}
/** What goes to the lender out of a contract's pay, given what's owed now. */
export const repayOf = (biz, pay) => repay([...biz.loans], pay);


/**
 * Machines. A machine with a `station` stands on your floor (you place it, floor.js): you can own
 * two of each kind, the second named "Paint 2" like the bins (decision 85, Mark's default). The
 * others are upgrades you keep. `caps` raises how much a station holds.
 */
export const SHOP = [
  { id: "paint", kind: "paint", station: "PAINT", name: "Paint machine", price: 80, wear: 10, blurb: "Paints widgets. Needs servicing every 10 jobs." },
  { id: "sturdy", kind: "paint", station: "PAINT", name: "Sturdy paint machine", price: 170, wear: 5, blurb: "Paints widgets. Wears 5% a job: half the servicing." },
  { id: "assembler", kind: "assemble", station: "ASSEMBLE", name: "Assembler", price: 120, wear: 10, blurb: "Puts a red, a blue and a green box together into one crate. Wears 10% a crate." },
  { id: "bigpack", name: "Bigger pack table", price: 50, caps: { PACK: 9 }, blurb: "Pack holds 9 things instead of 6." },
  { id: "bigbins", name: "Bigger bins", price: 30, caps: { BIN: 10 }, blurb: "Each bin holds 10 instead of 5." },
];

// Your crew (decision #56): the robots you can put on a shift. You start with two; between
// quarters you can recruit more (a one-time fee) and train the ones you have in a new skill. A
// trained skill raises the wage like any skill, and a third skill jumps it a tier (wages.js).
export const START_CREW = []; // a run starts with just you (decision 95)
export const RECRUITS = { dot: 10, nib: 10, cog: 10, tock: 10, gary: 40, rusty: 40, vex: 60, doris: 80, bolt: 120 };
// Every visit offers one of each tier (Mike: "at least one low-skill worker and one high skill
// expensive worker and then maybe something in between"): a blank robot to train up yourself, one
// with a skill or two, and one who can do everything. A tier with nobody left is skipped.
const TIERS_OF_RECRUITS = [["dot", "nib", "cog", "tock"], ["gary", "rusty", "vex"], ["doris", "bolt"]];
const CHEAP = TIERS_OF_RECRUITS[0];

// A cheap recruit comes with a little something, by chance (Mike: "a random chance of either being
// zero skills or ... one skill and maybe an attribute ... but not two skills and not two
// attributes"): no skill or one, and no trait or one. Fixed for the visit, and kept once recruited.
function cheapKit(biz, id) {
  let a = ((biz.quarters + 1) * 7919 + [...id].reduce((h, ch) => h * 31 + ch.charCodeAt(0), 7)) >>> 0;
  const rnd = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  const kit = [];
  const skills = trainableNow(biz); // no Assembly until you own an assembler
  if (rnd() < 0.6) kit.push(skills[Math.floor(rnd() * skills.length)]);
  if (rnd() < 0.5) kit.push(TRAINABLE_ATTRS[Math.floor(rnd() * TRAINABLE_ATTRS.length)]);
  return kit;
}
/** What a cheap robot came with: kept from when you recruited them, or this visit's roll. */
const kitOf = (biz, id) => biz.kit?.[id] ?? (CHEAP.includes(id) && !biz.crew.includes(id) ? cheapKit(biz, id) : []);
/** A recruit's fee. A cheap one costs $5 more for each thing it came with. */
export const recruitPrice = (biz, id) => RECRUITS[id] + (CHEAP.includes(id) ? 5 * kitOf(biz, id).length : 0);
export const TRAIN_PRICE = 20;
export const TRAINABLE = ["packing", "painting", "assembly", "repair"];
/** What you can train now: Assembly only once you own an assembler (it's no use before). */
export const trainableNow = (biz) => TRAINABLE.filter((k) => k !== "assembly" || machinesOf(biz, "assemble").length > 0);
// Attributes can be trained too, at the same price, and count the same way toward the wage.
// No Smart for now (decision 93): robots rarely think, so it bought nothing.
export const TRAINABLE_ATTRS = ["fast", "nimble", "steady"];

/** A robot (`c`, from brains.js CANDIDATES) as your business has them: their own skills plus what
 *  you've trained. */
export function robotOf(biz, c) {
  const t = [...kitOf(biz, c.id), ...(biz.trained[c.id] ?? [])];
  const skills = [...c.skills, ...t.filter((k) => TRAINABLE.includes(k))];
  const attributes = [...c.attributes, ...t.filter((k) => TRAINABLE_ATTRS.includes(k))];
  return { ...c, skills, attributes, wage: wageOf(skills, attributes) };
}

/** What your whole crew costs for a shift if everyone works it: the most a shift can cost. Shown
 *  on the board next to the budget (decision 71). `candidates` is brains.js CANDIDATES. */
export function crewCost(biz, candidates) {
  return biz.crew.reduce((a, id) => a + robotOf(biz, candidates.find((c) => c.id === id)).wage, 0);
}

// The same few choices for the whole visit: a small seeded shuffle per quarter.
function pickFew(list, n, seed) {
  let a = (seed * 2654435761) >>> 0;
  const rnd = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.slice(0, n);
}

// The pools are what you didn't have when this visit started, so buying or recruiting one keeps the
// same three on show (marked done) instead of dealing a new one.

// The board opens a section at a time (decision 94, Mark's schedule; Mike approved Pam's mocks):
// quarter 1 is contracts, reputation and the floor editor; Recruit opens in quarter 2, Machines in
// 3, Training in 4, and the Assembler joins Machines in 5. Values are `biz.quarters` (0 = quarter 1).
// The board shows a closed section as a shutter; recruit(), train() and buy() themselves don't check.
export const OPENS = { recruit: 1, machines: 2, training: 3, assembler: 4 };
/** Is this part of the board open yet? */
export const isOpen = (biz, part) => biz.quarters >= OPENS[part];
/** It opened this quarter (the board marks it "Now open"). */
export const justOpened = (biz, part) => biz.quarters === OPENS[part];

/** The three robots you can recruit this visit (fewer once most of them work for you). */
export const recruitOffers = (biz) => TIERS_OF_RECRUITS
  .map((ids, t) => pickFew(ids.filter((id) => !biz.crew.includes(id) || biz.recruitedNow.includes(id)), 1, biz.quarters * 3 + t + 1)[0])
  .filter(Boolean);

/** The three machines this visit. A paint machine is always among them until you own one. */
export function machineOffers(biz) {
  // A floor machine is on offer until you have two of its kind; an upgrade until you have it.
  const had = (id) => { const m = SHOP.find((x) => x.id === id); return m.station ? !canAdd(biz, m) && !biz.boughtNow.includes(id) : owns(biz, id) && !biz.boughtNow.includes(id); };
  const hadPaint = biz.machines.some((x) => kindOfMachine(x) === "paint" && !biz.boughtNow.includes(x.id));
  const open = SHOP.filter((m) => !had(m.id) && (m.id !== "assembler" || isOpen(biz, "assembler")));
  const paint = hadPaint ? [] : open.filter((m) => m.id === "paint");
  const rest = pickFew(open.filter((m) => !paint.includes(m)).map((m) => m.id), 3 - paint.length, biz.quarters + 7);
  return [...paint, ...open.filter((m) => rest.includes(m.id))].sort((x, y) => x.price - y.price);
}

/** Recruit a robot onto your crew for its fee. */
export function recruit(biz, id) {
  if (RECRUITS[id] == null || biz.crew.includes(id)) return false;
  const price = recruitPrice(biz, id);
  if (biz.money < price) return false;
  (biz.kit ??= {})[id] = kitOf(biz, id);
  biz.money -= price;
  biz.costs = (biz.costs ?? 0) + price;
  biz.crew.push(id);
  biz.recruitedNow.push(id);
  return true;
}

/** Teach one of your robots a skill or an attribute. */
export function train(biz, c, skill) {
  const id = c.id, r = robotOf(biz, c);
  if (!biz.crew.includes(id) || biz.money < TRAIN_PRICE || r.skills.includes(skill) || r.attributes.includes(skill)) return false;
  biz.money -= TRAIN_PRICE;
  biz.costs = (biz.costs ?? 0) + TRAIN_PRICE;
  (biz.trained[id] ??= []).push(skill);
  return true;
}

// One board per quarter: a contract in a small and a large size (same color, so you take one or
// neither) and a side contract of another color. Boxes of 3; pay when they've all shipped. The
// supply only gives out red, so blue and green need a paint machine.
// Quarters start short and loose and ramp to tight (decision 103, Mike: "start out with short
// rounds and way more time than you need ... ramp up to the point where you'll barely be able to
// meet your quotas"): each board has its own number of shifts, and every contract is due at the end
// of the last one.
const TIERS = [
  // Boards 1 and 2 have no side contract: it would be painted, and Machines opens in quarter 3 (decision 94).
  { shifts: 1, main: { color: "red", small: [3, 50], large: null }, side: null }, // you alone, 3 boxes (Mike)
  { shifts: 1, main: { color: "red", small: [5, 60], large: [8, 100] }, side: null },
  { shifts: 2, main: { color: "green", small: [6, 180], large: [9, 270] }, side: { color: "red", count: 30, pay: 130 } },
  { shifts: 3, main: { color: "green", small: [12, 330], large: [18, 510] }, side: { color: "red", count: 75, pay: 310 } },
  { shifts: 3, main: { color: "blue", small: [15, 420], large: [22, 620] }, side: { color: "red", count: 78, pay: 360 } },
];
/** The first quarter (0-based) with a side contract; before it the board shows that column shut. */
export const SIDE_FROM = TIERS.findIndex((t) => t.side);
const tierOf = (biz) => TIERS[Math.min(biz.quarters, TIERS.length - 1)];
/** Shifts in this quarter (decision 103: 1, 1, 2, 3, 3, then 3). Every contract is due at the end of the last. */
export const shiftsOf = (biz) => tierOf(biz).shifts;

export function newBusiness() {
  // `machines` are the floor machines you bought ({ id, key }: the shop item and its station),
  // `floor` where everything stands (floor.js).
  return { money: START_MONEY, loans: [], quarters: 0, wins: 0, machines: [], upgrades: [], floor: newFloor(), crew: [...START_CREW], trained: {},
    recruitedNow: [], boughtNow: [],
    // Named on the business license before the first quarter (decision 74).
    name: "", owner: "",
    // For the front page at the end: contracts taken, and the best quarter's result.
    taken: 0, best: null,
    rep: REP.max, // reputation, in thirds of a pip (reputation.js)
    // The whole run's money, for the front page: what contracts paid, and everything spent (crew pay,
    // the lender's cuts, recruiting, training, machines). Loans aren't revenue.
    revenue: 0, costs: 0 };
}

/** Names the license's dice offers. Plain, slightly old-fashioned firm names. */
export const BUSINESS_NAMES = ["Clank & Sons", "Widgetworks", "Boxwell & Co.", "Rivet Brothers", "Gearhart Supply",
  "Sprocket Ltd.", "Bolt & Daughters", "Cogsworth Shipping", "Ratchet & Reed", "Tinplate Goods"];
export const randomBusinessName = (not = "") => {
  const pool = BUSINESS_NAMES.filter((n) => n !== not);
  return pool[Math.floor(Math.random() * pool.length)];
};

/**
 * Whether the run is over, and why: "reputation" when it has run out and no client will sign
 * (decision 78). Being broke isn't its own ending: with no crew you can afford, contracts get
 * missed and reputation follows (Mark). `candidates` is unused, kept for callers.
 */
export function outOfBusiness(biz, candidates) {
  return ruined(biz.rep ?? REP.max) ? "reputation" : null;
}

/** The cheapest robot on your crew, per shift: below this, a shift can only be you alone. */
export function cheapestWage(biz, candidates) {
  return Math.min(...biz.crew.map((id) => robotOf(biz, candidates.find((c) => c.id === id)).wage));
}

/**
 * This quarter's contracts, as a flat list: the small and large of the main color (`size`
 * "small" / "large"), then the side contract ("side", from board 3 on), then crates if you own an
 * assembler. Past the last board, the last one again at
 * 15% more pay per quarter.
 */
export function board(biz) {
  const T = tierOf(biz), extra = Math.max(0, biz.quarters - (TIERS.length - 1));
  const pay = (p) => Math.round((p * 1.15 ** extra) / 10) * 10;
  const needs = (color) => (color === "red" ? null : "paint");
  const q = biz.quarters;
  // Clients offer less of everything (size and pay) to a business with a worse reputation.
  return [
    { id: `${q}-s`, size: "small", color: T.main.color, count: T.main.small[0], pay: pay(T.main.small[1]), needs: needs(T.main.color) },
    // Board 1 has one contract only; it counts as a Small for reputation.
    ...(T.main.large ? [{ id: `${q}-l`, size: "large", color: T.main.color, count: T.main.large[0], pay: pay(T.main.large[1]), needs: needs(T.main.color) }] : []),
    ...(T.side ? [{ id: `${q}-x`, size: "side", color: T.side.color, count: T.side.count, pay: pay(T.side.pay), needs: needs(T.side.color) }] : []),
    // Once you own an assembler, a crates contract too: a red, a blue and a green box each, so it
    // also needs paint (decision 85).
    ...(machinesOf(biz, "assemble").length ? [{ id: `${q}-c`, size: "crate", color: "crate", ...cratesOffer(q), needs: "assembler" }] : []),
  ].map((c) => scaleOffer(c, biz.rep ?? REP.max));
}
/** The crates contract (Mark, decision 87): 3 crates on boards 1 and 2, 4 on 3 and 4, then one more
 *  every two quarters; $110 a crate on board 1 and $10 more a crate each quarter. So $330, $360,
 *  $520, $560 on boards 1 to 4. */
export const cratesOffer = (q) => { const count = 3 + Math.floor(q / 2); return { count, pay: (110 + 10 * q) * count }; };

const kindOfMachine = (x) => SHOP.find((m) => m.id === x.id)?.kind;
export const owns = (biz, id) => biz.upgrades.includes(id) || biz.machines.some((x) => x.id === id);
/** Your floor machines of one kind ("paint", "assemble"). */
export const machinesOf = (biz, kind) => (biz.machines ?? []).filter((x) => kindOfMachine(x) === kind);
/** Can you own another of this floor machine? Two of a kind at most. */
export const canAdd = (biz, m) => machinesOf(biz, m.kind).length < 2;
/** Do you own what a contract needs? Paint jobs need a paint machine (either kind); crates an assembler (and paint). */
export const hasMachine = (biz, needs) => !needs
  || (needs === "paint" ? machinesOf(biz, "paint").length > 0 : needs === "assembler" ? machinesOf(biz, "assemble").length > 0 && machinesOf(biz, "paint").length > 0 : false);
/** Why a contract can't be taken yet, in words, or "". */
export const missingFor = (biz, c) => (hasMachine(biz, c.needs) ? ""
  : c.needs === "assembler" && !machinesOf(biz, "assemble").length ? "Needs an assembler, and you don't own one yet."
  : "Needs a paint machine, and you don't own one yet.");

/** Buy a machine. A floor machine waits in storage until you place it (floor.js). */
export function buy(biz, id) {
  const m = SHOP.find((x) => x.id === id);
  if (!m || biz.money < m.price) return false;
  if (m.station ? !canAdd(biz, m) : owns(biz, id)) return false;
  biz.money -= m.price;
  biz.costs = (biz.costs ?? 0) + m.price;
  if (m.station) {
    const n = machinesOf(biz, m.kind).length;
    const key = n ? `${m.station}_2` : m.station;
    biz.machines.push({ id, key });
    addToStorage(biz.floor, key);
  } else biz.upgrades.push(id);
  biz.boughtNow.push(id);
  return true;
}
/** The shop item standing at this station on your floor. */
export const machineAt = (biz, key) => SHOP.find((m) => m.id === biz.machines.find((x) => x.key === key)?.id) ?? null;

/** Can this contract join the ones already picked? One contract per color. */
export const clashes = (picked, c) => picked.some((p) => p.id !== c.id && p.color === c.color);

/** "1 shift", "3 shifts". */
export const shiftsText = (n) => `${n} ${n === 1 ? "shift" : "shifts"}`;
const list = (cs) => cs.map((c) => (c.color === "crate" ? `${c.count} crates` : `${c.count} ${c.color} boxes`)).join(", ").replace(/, ([^,]*)$/, " and $1");

/** The parts of a level that come from your floor: its stations as you laid them out (the
 *  anchors, then what's placed; what's in storage isn't there), where they stand, and each
 *  machine's wear per job. */
export function floorLevel(biz) {
  const floor = biz.floor ?? newFloor();
  return {
    stations: ["SUPPLY", ...Object.keys(floor.at).filter((k) => k !== "SUPPLY").sort(), "DOCK"],
    positions: positionsOf(floor),
    stored: [...floor.storage], // yours, but not on the floor: the crew is told (brains.js)
    wearOf: Object.fromEntries(biz.machines.map((x) => [x.key, SHOP.find((m) => m.id === x.id).wear])),
  };
}

/** The level a quarter plays as: level 6's floor, with a paint station only if you own one. */
// `candidates` (brains.js CANDIDATES) gives the floor your crew with their trained skills.
export function quarterLevel(base, biz, contracts, candidates = []) {
  const pay = contracts.reduce((a, c) => a + c.pay, 0);
  const caps = Object.assign({}, ...biz.upgrades.map((id) => SHOP.find((x) => x.id === id).caps ?? {}));
  return {
    ...base, name: "Quarter",
    ...floorLevel(biz),
    pool: [...biz.crew],
    roster: Object.fromEntries(candidates.filter((c) => biz.crew.includes(c.id)).map((c) => [c.id, robotOf(biz, c)])),
    caps,
    order: contracts.map((c) => ({ color: c.color, count: c.count })),
    quarter: { shifts: shiftsOf(biz), budget: biz.money },
    contracts,
    owner: biz.owner, business: biz.name, // the robots call you by name (decision 74)
    start: `Ship ${list(contracts)} by the end of the quarter, ${shiftsText(shiftsOf(biz))}. Each contract pays when all its boxes have shipped (up to $${pay}). ${WORDS.crewPay} comes out of your funds at <b>Start</b>.`,
  };
}

/**
 * What each contract earned: `done` is what shipped of each, in the level's order. `cut` is what
 * went to the lender out of it. `loans` (what's owed on each, before the quarter) is updated.
 */
export function payouts(contracts, done, loans = []) {
  return contracts.map((c, i) => {
    const won = done[i] >= c.count;
    const cut = won ? repay(loans, c.pay) : 0;
    return { c, won, pay: won ? c.pay : 0, cut };
  });
}

/**
 * Before a quarter: what the picked contracts bring in if they all ship, after the lender's share.
 * Wages aren't in it: you don't know them until the shifts run (Mike, decision #64). Your money is
 * the quarter's budget, and wages come out of it.
 */
export function forecast(biz, contracts) {
  const loans = [...biz.loans];
  const pays = payouts(contracts, contracts.map((c) => c.count), loans);
  const pay = pays.reduce((a, p) => a + p.pay, 0), repaid = pays.reduce((a, p) => a + p.cut, 0);
  return { budget: biz.money, pay, repay: repaid, gain: pay - repaid, debtAfter: loans.reduce((a, l) => a + l, 0) };
}

/** The quarter's over and you're back at the board. `left` is your money after the shifts' pay. */
export function settle(biz, contracts, done, left) {
  const before = biz.money;
  biz.costs = (biz.costs ?? 0) + Math.max(0, before - left); // the quarter's crew pay
  biz.money = left;
  let won = 0;
  const repBefore = biz.rep ?? REP.max;
  biz.rep = afterQuarter(repBefore, payouts(contracts, done));
  for (const p of payouts(contracts, done, biz.loans)) {
    biz.money += p.pay - p.cut;
    biz.revenue = (biz.revenue ?? 0) + p.pay;
    biz.costs += p.cut; // the lender's share
    if (p.won) { biz.wins++; won++; }
  }
  // For the board's "Last quarter" line: contracts shipped, and what the quarter did to the budget.
  biz.last = { won, of: contracts.length, net: Math.round(biz.money - before), rep: [repBefore, biz.rep] };
  biz.taken = (biz.taken ?? 0) + contracts.length;
  biz.best = biz.best == null ? biz.last.net : Math.max(biz.best, biz.last.net);
  biz.loans = biz.loans.filter((l) => l > 0); // paid off
  biz.quarters++;
  biz.recruitedNow = [];
  biz.boughtNow = [];
}
