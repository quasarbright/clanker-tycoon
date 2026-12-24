// Every state of the game's screens and every action on the floor, staged in the real game. The
// gallery (gallery.html) lists these and opens each one as index.html?case=<id>, where storage is a
// throwaway copy in memory, nothing is logged and robots answer from a script. A new screen, button
// state or action gets a case here.
import { STATIONS, standPoint, playerDo, playerGo, setProgram } from "./sim.js";
import { parseProgram } from "./lang.js";
import { CANDIDATES } from "./brains.js";
import { HAUL, PACK, PAINT, FIX } from "./demo.js";
import { markTutorialSeen } from "./saves.js";

const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ct; // window.ct, the game's handle

// ---------- staging ----------
const JOBS = {
  blip: ["Carry red widgets from Supply to Pack.", "Okay! Sorry. Yes. Red widgets, Supply to Pack.", HAUL],
  pip: ["Pack boxes and ship them from the Dock.", "I pack, I ship, I wait happily in between!", PACK],
  vex: ["Paint red widgets blue and put them in Pack.", "Love it. Blue is a growth color.", PAINT],
  rusty: ["Service the paint machine when it's worn.", "Sure. She'll tell me when she needs it.", FIX],
  doris: ["Pack boxes and ship them from the Dock.", "I've packed more boxes than you've had lunches.", PACK],
};
/** A business between quarters: its board. `o` is anything on the business (money, crew, rep, …). */
function onBoard({ buy = [], floor, ...o } = {}) {
  ct.license("Clank & Sons", "Mike");
  ct.goLevel(7);
  const money = o.money ?? 420;
  Object.assign(ct.biz, { quarters: 5, crew: ["blip", "pip"], money: 9999, taken: 5, wins: 4 }, o, { money: 9999 });
  for (const id of buy) ct.buy(id);
  if (floor) { ct.biz.floor.at = { ...floor }; ct.biz.floor.storage = []; ct.biz.floor.fresh = []; }
  ct.biz.money = money;
  ct.openBoard();
}
const sign = (which) => $$("[data-contract]").at(which)?.click();
const FLOOR = { BIN_1: 0, PAINT: 1, PACK: 4, SUPPLY: 3, BIN_2: 6 };
/** Before a shift: a contract signed (the last one by default), the crew you name put on it. */
function onPlan({ crew = [], contract = -1, roster = ["blip", "pip", "vex", "rusty"], ...o } = {}) {
  onBoard({ crew: roster, money: 640, buy: ["paint"], floor: FLOOR, ...o });
  sign(contract);
  $("#boardGo").click();
  for (const id of crew) ct.hire(id);
}
/** Before a shift, with a crew on it and only `$have` left. */
const shortOf = (have, o) => { onPlan({ crew: ["blip", "pip", "vex"], ...o }); ct.quarter.money = ct.level.quarter.budget = have; ct.step(0); };
/** Open the lender's slip, by Start. */
const lean = () => $("#crewReady [data-lender]").click();
const brief = (id) => ct.give(id, (JOBS[id] ?? JOBS.blip)[0]);
/** A shift that's running, with `crew` at their jobs (`idle`: standing by instead). */
async function onShift({ crew = [], idle = false, night = false, contract = 1, ...o } = {}) {
  onPlan({ crew, contract, ...o });
  await Promise.all(crew.map(brief));
  if (night) { ct.begin(); finish(false); $('#endScreen [data-go="next"], #endScreen .ct-btns button')?.click(); }
  ct.begin();
  if (idle) for (const w of ct.game.workers) setProgram(ct.game, w, parseProgram("wait(9999);"));
  // Played out? Start the case over, so an action never leaves you on a card about something else.
  setInterval(() => { if (ct.game.over) location.reload(); else ct.game.lastProgress = ct.game.t; }, 500);
}
/** Play on for `s` seconds at once. */
const skip = (s) => { for (let i = 0; i < s * 30 && !ct.game.over; i++) ct.step(1 / 30); };
/** Do it now, and again every `s` seconds. */
const every = (s, fn) => { fn(); setInterval(() => { if (!ct.game.over) fn(); }, s * 1000); };

const widget = (color) => ({ id: ++ct.game.ids, kind: "widget", color });
const box = (color) => ({ id: ++ct.game.ids, kind: "box", colors: [color, color, color] });
const crate = () => ({ id: ++ct.game.ids, kind: "crate" });
/** What sits at a station. */
function stock(key, ...items) { ct.game.stations[key] = items; ct.game.version++; }
/** Stand someone ("you" or a robot's id) at a station, holding something or nothing. */
function stand(id, key, holding = null) {
  const g = ct.game, w = id === "you" ? g.player : ct.worker(id), p = standPoint(key, { x: STATIONS[key].x, y: 64 });
  Object.assign(w, { x: p.x, y: p.y, station: key, act: null, holding });
  g.version++;
}
const you = (a) => playerDo(ct.game, a);
/** The shift ends now, with every contract shipped or only some of it. */
function finish(all, share = 0.4) {
  const g = ct.game;
  g.order.forEach((l) => { l.done = all ? l.count : Math.floor(l.count * share); });
  Object.assign(g, { over: true, won: all, t: g.level.quarter ? 120 : g.t });
  g.events.push({ type: "end" });
  ct.step(0);
}
/** The last shift of a quarter ends. */
async function settle(all, o) {
  await onPlan({ crew: ["blip", "pip"], ...o });
  ct.quarter.shift = ct.level.quarter.shifts;
  ct.showShift();
  await Promise.all(["blip", "pip"].map(brief));
  ct.begin();
  finish(all);
}
function businesses() {
  const names = [["Clank & Sons", 3, 260, 9], ["Boxwell & Co.", 6, 1180, 5], ["Rivet Brothers", 1, 100, 9], ["The Extremely Fine Widget Co", 11, 4205, 2]];
  names.forEach(([name, quarters, money, rep]) => {
    ct.biz = null;
    ct.license(name, "Mike");
    Object.assign(ct.biz, { quarters, money, rep, runId: undefined });
    ct.openBoard(); ct.saveNow();
  });
}
const type = (sel, v) => { const i = $(sel); i.value = v; i.dispatchEvent(new Event("input", { bubbles: true })); };
const point = (el, kind, x, y) => el.dispatchEvent(new PointerEvent(kind, { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, buttons: kind === "pointerup" ? 0 : 1, clientX: x, clientY: y }));
/** Pick a machine up in the floor editor and hold it over a slot (or over storage: -1). */
async function holdOver(from, slot) {
  ct.openEditor();
  await wait(1100); // the camera is still coming up over the floor
  const el = $(from), a = el.getBoundingClientRect();
  const b = (slot < 0 ? $("#storage") : $$("#slots .ct-slot")[slot]).getBoundingClientRect();
  point(el, "pointerdown", a.x + a.width / 2, a.y + a.height / 2);
  for (const k of [0.3, 0.7, 1]) point(el, "pointermove", a.x + a.width / 2 + (b.x + b.width / 2 - a.x - a.width / 2) * k, a.y + a.height / 2 + (b.y + b.height / 2 - a.y - a.height / 2) * k);
}

// ---------- the cases ----------
/** [id, name, what it shows, run]. Grouped the way you meet them in the game. */
export const GROUPS = [
  ["Menu and license", [
    ["menu-first", "Main menu, first visit", "No runs yet, so there's nothing to continue or load.", () => {}],
    ["menu-saves", "Main menu, with runs", "Continue picks up the newest run, and its name is on the building.", () => { businesses(); ct.showMenu(); }],
    ["load", "Load a run", "One folder per business, newest first.", () => { businesses(); ct.showMenu(); ct.openLoad(); }],
    ["load-delete", "Delete a run?", "The trash button asks before anything goes in the shredder.", async () => { businesses(); ct.showMenu(); ct.openLoad(); await wait(100); $(".ct-file-trash").click(); }],
    ["load-shred", "Shredding a run", "Delete feeds the file through the shredder. Replay to see it again.", async () => { businesses(); ct.showMenu(); ct.openLoad(); await wait(900); $(".ct-file-trash").click(); await wait(500); $(".ct-file-btns .is-delete").click(); }],
    ["license", "License, unsigned", "Open for business waits for your name. The sign outside spells what you type.", () => { ct.biz = null; ct.openBoard(); }],
    ["license-signed", "License, signed", "Named and signed, ready to open.", () => { ct.biz = null; ct.openBoard(); type("#licenseName", "Boxwell & Co."); type("#licenseOwner", "Mike"); }],
    ["license-stamp", "License, approved", "The lender's stamp lands when you open.", async () => { ct.biz = null; ct.openBoard(); type("#licenseName", "Boxwell & Co."); type("#licenseOwner", "Mike"); await wait(900); $("#licenseGo").click(); }],
    ["tutorial", "Tutorial, lesson 1", "You alone, with the lesson bar and Skip.", () => ct.startTutorial("menu")],
    ["tutorial-done", "Tutorial, lesson done", "The card at the end of a lesson.", () => { ct.startTutorial("menu"); ct.begin(); finish(true); }],
  ]],
  ["Quarter board", [
    ["board-first", "Quarter 1", "One contract. The other sections are still behind shutters.", () => onBoard({ quarters: 0, crew: [], money: 100, taken: 0, wins: 0 })],
    ["board-second", "Quarter 2", "The recruiting office opens.", () => onBoard({ quarters: 1, crew: [], money: 150 })],
    ["board-open", "Everything open", "Recruits, machines and training, with money to spend.", () => onBoard({ money: 900, buy: ["paint"] })],
    ["board-signed", "A contract signed", "Your signature, the stamp, and what the quarter would pay.", async () => { onBoard({ money: 900, buy: ["paint"] }); await wait(700); sign(1); }],
    ["board-both", "Two contracts signed", "A size of the main contract and the side contract.", () => { onBoard({ money: 900, buy: ["paint"] }); sign(1); sign(2); }],
    ["board-crates", "With an assembler", "Crates are a third kind of contract.", () => { onBoard({ money: 900, buy: ["paint", "assembler"] }); sign(-1); }],
    ["board-locked", "Contract you can't take", "Blue needs a paint machine, so it can't be signed yet.", () => onBoard({ money: 420 })],
    ["board-broke", "Can't afford it", "Buttons say how much you're short, and the lender peeks out.", () => onBoard({ money: 25, crew: ["blip", "pip", "vex"] })],
    ["board-lender", "The lender's slip", "Borrow, from the lender's spot by your funds.", async () => { onBoard({ money: 60 }); await wait(100); $("#lenderSpot").click(); }],
    ["board-owing", "Owing the lender", "What you owe sits under the lender. At three loans, no more.", () => onBoard({ money: 300, loans: [110, 110, 275] })],
    ["board-train", "Training menu", "Skills and traits one robot can still learn.", async () => { onBoard({ money: 420 }); await wait(100); $("[data-train-open]").click(); }],
    ["board-rep", "Lower reputation", "Smaller offers, with the full ones struck through.", () => onBoard({ money: 420, rep: 5, buy: ["paint"] })],
    ["board-edge", "One miss from closing", "At one pip or less the board warns in red.", () => onBoard({ money: 420, rep: 2, buy: ["paint"] })],
    ["board-owned", "Everything bought", "Nothing left to buy.", () => onBoard({ money: 900, buy: ["paint", "sturdy", "assembler", "bigpack", "bigbins"], crew: ["blip", "pip", "vex", "rusty", "doris"] })],
  ]],
  ["Before a shift", [
    ["plan-swap", "First quarter's hint", "The one hint in a run: swap Supply and Pack.", () => onPlan({ quarters: 0, roster: [], buy: [], floor: undefined, money: 100 })],
    ["plan-empty", "Nobody scheduled", "Your crew is on the right. Pick who works this shift.", () => onPlan()],
    ["plan-waiting", "Needs instructions", "Start waits until everyone on the shift is ready.", () => onPlan({ crew: ["blip", "pip"] })],
    ["plan-reading", "Reading", "A robot working out what you wrote.", () => { slow = 1e9; onPlan({ crew: ["blip"] }); brief("blip"); }],
    ["plan-ready", "Ready", "A crew that can start.", async () => { onPlan({ crew: ["blip", "pip", "vex"] }); await Promise.all(["blip", "pip", "vex"].map(brief)); }],
    ["plan-problem", "Can't do this", "They say what's wrong in their own words.", async () => { problem = "I don't have the Painting skill, so I can't paint these. Could Vex do the painting while I carry?"; onPlan({ crew: ["blip"] }); await ct.give("blip", "Paint the widgets blue and pack them."); }],
    ["plan-stored", "Machine still in storage", "The painter says so, and reads again once you place it.", async () => { problem = "Love the vision. The paint machine's still in storage, though. Put it on the floor and I'm all yours."; onPlan({ crew: ["vex"], floor: undefined }); await brief("vex"); problem = ""; }],
    ["plan-back", "Back on shift", "Taken off and scheduled again: they kept their instructions and chat.", async () => { onPlan({ crew: ["blip", "pip"] }); await Promise.all(["blip", "pip"].map(brief)); $('#crew [data-open="blip"]').click(); $("[data-fire]").click(); ct.hire("blip"); }],
    ["plan-short", "Can't pay the crew", "The shift costs more than you have, so the lender leans in.", () => shortOf(25)],
    ["plan-short-slip", "Borrowing between shifts", "The same slip and loans as on the board.", () => { shortOf(25); lean(); }],
    ["plan-short-max", "Short, at three loans", "No more loans until you pay up.", () => { shortOf(25, { loans: [110, 110, 275] }); lean(); }],
    ["plan-alone", "Can't pay anyone", "Work the shift alone, or borrow.", () => { onPlan(); ct.quarter.money = 2; }],
    ["plan-night", "Night shift", "Every second shift of a quarter is a night shift.", async () => { onPlan({ crew: ["blip", "pip"] }); await Promise.all(["blip", "pip"].map(brief)); ct.begin(); finish(false); $("#endScreen .ct-btns button").click(); }],
    ["edit", "Edit floor", "Drag machines between slots. The Dock and your desk are bolted down.", () => { onPlan({ floor: undefined }); ct.openEditor(); }],
    ["edit-new", "A new machine", "Bought and waiting in storage: Edit floor pulses.", () => onPlan({ floor: undefined })],
    ["edit-drag", "Holding a machine over a slot", "The slot under it lights up.", async () => { onPlan(); await holdOver('.ct-st[data-key="PAINT"]', 2); }],
    ["edit-swap", "Holding a machine over another", "They trade places.", async () => { onPlan(); await holdOver('.ct-st[data-key="PACK"]', 1); }],
    ["edit-refused", "A swap that can't happen", "Supply can't go in storage.", async () => { onPlan({ floor: undefined }); await holdOver('.ct-stored', 5); }],
    ["edit-store", "Into storage", "The storage list lights up under a machine.", async () => { onPlan(); await holdOver('.ct-st[data-key="PAINT"]', -1); }],
  ]],
  ["On the floor: you", [
    ["you-idle", "Hands empty", "Standing by, with nothing to do here.", () => onShift()],
    ["you-walk", "Walking", "Click a station, or use WASD and the arrow keys.", async () => { await onShift(); let to = 0; every(2.6, () => playerGo(ct.game, ["BIN_1", "DOCK", "BIN_2", "SUPPLY"][to++ % 4])); }],
    ["you-supply", "At Supply", "What you can take floats over your head.", async () => { await onShift(); stand("you", "SUPPLY"); }],
    ["you-carry", "Carrying a widget", "Up over your head, and you can put it down.", async () => { await onShift(); stand("you", "PACK", widget("red")); }],
    ["you-pack-choices", "At Pack, choices", "Every color there are three of, and what you could pick up.", async () => { await onShift({ buy: ["paint", "bigpack"] }); stock("PACK", ...["red", "red", "red", "blue", "blue", "blue"].map(widget), box("red")); stand("you", "PACK"); }],
    ["you-pack", "Packing", "Three widgets fold into a box.", async () => { await onShift(); every(4, () => { stock("PACK", ...["red", "red", "red"].map(widget)); stand("you", "PACK"); you({ action: "pack", color: "red" }); }); }],
    ["you-paint-choices", "At Paint, choices", "Only the colors your contracts want.", async () => { await onShift(); stand("you", "PAINT", widget("red")); }],
    ["you-paint", "Painting", "On the turntable, under the sprayer. The dial shows the wear.", async () => { await onShift(); let wear = 10; every(3.2, () => { ct.game.wear.PAINT = wear = (wear + 10) % 100; stand("you", "PAINT", widget("red")); you({ action: "paint", color: "blue" }); }); }],
    ["you-service", "Servicing", "Winds the dial back to zero.", async () => { await onShift(); every(4.5, () => { ct.game.wear.PAINT = 90; stand("you", "PAINT"); you({ action: "service" }); }); }],
    ["you-assemble", "Assembling a crate", "A red, a blue and a green box become one crate.", async () => { await onShift({ buy: ["paint", "assembler"], floor: { ...FLOOR, ASSEMBLE: 7 } }); every(4.5, () => { ct.game.wear.ASSEMBLE = 20; stock("ASSEMBLE", ...["red", "blue", "green"].map(box)); stand("you", "ASSEMBLE"); you({ action: "assemble" }); }); }],
    ["you-ship", "Shipping", "Into the truck. A contracted color counts.", async () => { await onShift(); every(3, () => { stand("you", "DOCK", box("blue")); you({ action: "putDown" }); }); }],
    ["you-ship-wrong", "Shipping the wrong color", "Not ordered: it's gone, and nobody pays for it.", async () => { await onShift(); every(3, () => { stand("you", "DOCK", box("green")); you({ action: "putDown" }); }); }],
    ["you-crate", "Shipping a crate", "The biggest thing you can carry.", async () => { await onShift({ contract: -1, buy: ["paint", "assembler"], floor: { ...FLOOR, ASSEMBLE: 7 } }); every(4, () => { stand("you", "DOCK", crate()); setTimeout(() => you({ action: "putDown" }), 1500); }); }],
    ["you-full", "No room", "What it says when something can't be done.", async () => { await onShift(); every(3, () => { stock("BIN_1", ...Array.from({ length: 5 }, () => widget("red"))); stand("you", "BIN_1", widget("red")); you({ action: "putDown" }); }); }],
  ]],
  ["On the floor: robots", [
    ["crew-day", "A crew at work", "Four robots on a day shift.", () => onShift({ crew: ["blip", "pip", "vex", "rusty"] })],
    ["crew-night", "A night shift", "The same floor, second shift of the quarter.", () => onShift({ crew: ["blip", "pip", "vex", "rusty"], night: true })],
    ["bot-think", "Thinking", "A question mark: something unexpected came up.", async () => { await onShift({ crew: ["blip"], idle: true }); slow = 1e9; ct.game.events.push({ type: "unexpected", worker: "blip", reason: "full", detail: "Pack is full" }); }],
    ["bot-yelled", "Heard you", "An exclamation mark: your words got them thinking.", async () => { await onShift({ crew: ["blip", "pip"], idle: true }); slow = 1e9; $("#yellInput").value = "Faster, please!"; $("#yellForm").requestSubmit(); }],
    ["bot-talk", "Talking", "A reply shows over them and in their chat.", async () => { await onShift({ crew: ["blip"], idle: true }); every(6, () => ct.bubble("blip", "Okay! Sorry. Yes. Red widgets, Supply to Pack.")); }],
    ["bot-desk", "At your desk", "They have a question only you can answer.", async () => { await onShift({ crew: ["blip"], idle: true }); ct.ask("blip", "Pack is full of red and nobody's packing. Should I pack, or keep carrying?"); }],
    ["bot-wait", "Waiting for something", "In words, never a filling bar.", async () => { await onShift({ crew: ["pip"] }); stock("PACK", widget("blue")); setProgram(ct.game, ct.worker("pip"), parseProgram('while (true) { move("PACK"); pack("blue"); }')); }],
    ["bot-fail", "Can't do that here", "Says why, right under them.", async () => { await onShift({ crew: ["blip"] }); setProgram(ct.game, ct.worker("blip"), parseProgram('while (true) { move("BIN_1"); putDown(); wait(2); }')); every(9, () => { ct.worker("blip").fails = 0; }); }],
    ["bot-worn", "Machine worn out", "It stops until someone services it, and the painter says that's what they're waiting for.", async () => { await onShift({ crew: ["vex"], idle: true }); ct.game.wear.PAINT = 100; stand("vex", "PAINT", widget("red")); }],
    ["bot-paused", "Paused", "The floor stops. Leaving now starts the shift over, and the card says so.", async () => { await onShift({ crew: ["blip", "pip"] }); skip(8); ct.setPaused(true); }],
    ["bot-crowd", "A full crew", "Every robot you can recruit, on one shift.", () => { const all = CANDIDATES.map((c) => c.id); return onShift({ crew: all, roster: all, idle: true, money: 2000 }); }],
  ]],
  ["Crew and chat", [
    ["chat-new", "A new robot", "Who they are, what they can do, and an empty conversation.", () => onPlan({ crew: ["vex"] })],
    ["chat-long", "A long conversation", "Only the conversation scrolls.", async () => { await onShift({ crew: ["blip", "pip"], idle: true }); ct.scene.factory.sel = "blip"; $$(".ct-convo")[0].click(); for (const [kind, text] of CHATTER) { answer = kind; await ct.say("blip", text); } }],
    ["chat-changed", "Changed instructions", "Every reply ends in what it changed.", async () => { await onShift({ crew: ["blip"], idle: true }); answer = "change"; await ct.say("blip", "Take the reds to Bin 1 from now on."); }],
    ["chat-once", "A one-off", "Done once, then back to the instructions.", async () => { await onShift({ crew: ["blip"], idle: true }); answer = "once"; await ct.say("blip", "Drop one red in Bin 1 first."); }],
    ["chat-hurt", "Thinking used up", "No thoughts left until one comes back.", async () => { await onShift({ crew: ["blip"], idle: true }); const w = ct.worker("blip"); setInterval(() => { if (w.budget) w.budget.n = 0; }, 200); }],
  ]],
  ["End of a shift", [
    ["end-shift", "Shift done", "More shifts to go in the quarter.", async () => { onPlan({ crew: ["blip", "pip"] }); await Promise.all(["blip", "pip"].map(brief)); ct.begin(); finish(false); }],
    ["end-shipped", "Every contract shipped", "The quarter's recap, stamped.", () => settle(true)],
    ["end-lender", "Shipped, with a loan", "The lender takes a share of each contract.", () => settle(true, { loans: [110, 110] })],
    ["end-borrowed", "Shipped, borrowed between shifts", "The loan has its own line, and doesn't count as the quarter's result.", async () => { shortOf(25); lean(); $('[data-loan="0"]').click(); ct.quarter.shift = ct.level.quarter.shifts; ct.showShift(); await Promise.all(["blip", "pip", "vex"].map(brief)); ct.begin(); finish(true); }],
    ["end-missed", "A contract missed", "No pay, and a pip of reputation gone.", () => settle(false)],
    ["end-over", "Out of business", "Reputation gone: the front page lands on your floor.", () => onBoard({ quarters: 4, rep: 0, loans: [110], money: 12, wins: 3, taken: 5, best: 320, revenue: 1210, costs: 1308 })],
  ]],
  ["Notices", [
    ["stale", "The game was updated", "Shown in a tab left open across an update.", () => { onPlan(); ct.showStale(); }],
    ["no3d", "No 3D graphics", "What a browser without WebGL gets.", () => { $("#world").hidden = true; $("#startScreen").classList.add("is-hidden"); $("#no3d").hidden = false; }],
  ]],
];
export const CASES = GROUPS.flatMap(([group, list]) => list.map(([id, name, note, run]) => ({ id, name, note, group, run })));

const CHATTER = [["talk", "Nice work today."], ["talk", "How is it going over there?"], ["change", "Take the reds to Bin 1 from now on."], ["once", "Drop one red in Bin 1 first."], ["talk", "Thanks, Blip."], ["change", "Back to carrying reds to Pack."]];

// ---------- the scripted robots ----------
let slow = 250, problem = "", answer = "talk";
async function script({ system, prompt }) {
  await wait(slow);
  const who = CANDIDATES.find((c) => system.includes(`You are ${c.name}`))?.id ?? "blip";
  const [said, reply, program] = JOBS[who] ?? JOBS.blip;
  return {
    reply: answer === "change" ? "Got it, that's my routine now. Sorry about before." : answer === "once" ? "One red to Bin 1, then right back to it!" : !/message|yell/i.test(prompt) || !ct.started ? reply : "Oh! Thank you. Sorry. I'll keep going.",
    instructions: said, problem, program: problem ? "" : program, kind: answer, summary: answer === "once" ? "drop one red in Bin 1" : "", onPurpose: true,
    now: answer === "once" ? 'move("SUPPLY"); pickUp("red"); move("BIN_1"); putDown();' : "",
  };
}

/** Open the game in case `id`. `document.body.dataset.case` says when it's ready. */
export async function play(id, handle) {
  ct = handle;
  ct.useFakeLlm(script);
  const c = CASES.find((x) => x.id === id);
  if (!c) return;
  await document.fonts.ready;
  markTutorialSeen();
  // A staged screen opens with the camera already there, not on its way from the menu.
  const world = ct.scene.world;
  world.jump = true;
  world.settle();
  await c.run();
  setTimeout(() => { world.jump = false; }, 600); // what you do in it glides as usual
  document.body.dataset.case = id;
}
