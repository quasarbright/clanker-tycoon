// The game screen: everything over the 3D floor, which scene.js draws. Phases: menu (pick a level) → plan (hire, write instructions) → run → end.
// You're on the floor yourself: walk with WASD / arrow keys or by clicking, and use the action bar
// (or Space and number keys) at a station. Shipping pays; with money you hire robots, give them
// instructions, and they do the work too. A level ends when today's order is filled.
import {
  newGame, step, applyLayout, resume, setProgram, setNow, goToDesk, atDesk, addWorker, removeWorker, playerGo, playerWalkTo,
  playerSteer, playerDo, orderLineText, actProgress, needsService, STATIONS, RULES, COLORS, capOf, kindOf, CRATE,
} from "./sim.js";
import { CANDIDATES, SKILLS, ATTRIBUTES, compile, respond, misfit, floorMoved, ownerName } from "./brains.js";
import { fitsContracts } from "./dryrun.js";
import { LEVELS } from "./levels.js";
import { backendLabel, useFakeLlm, BACKEND } from "./llm.js";
import { getKey, setKey, signIn, finishSignIn } from "./openrouter-auth.js";
import { WORDS, applyWords, aloneLine } from "./words.js";
import { startShift, logEvent, downloadLog } from "./playlog.js";
import { SLOTS, ANCHORS, NEVER_STORED, inSlot, place, store, keepInStorage, placeLeftovers } from "./floor.js";
import { ownerHeadSVG, ownerPhoto } from "./looks.js";
import { pic, faceHTML } from "./pictures.js";
import { scene } from "./scene.js";
import { demoGame, DEMO_LEVEL } from "./demo.js";
import { usd, newQuarter, shiftPayroll, payShift, closeShift, nextShift, restartShift, money, signed as signedText, shippedOf, shiftCost } from "./quarter.js";
import { LENDER, payBackOf, SHOP, shiftsOf, shiftsText, newBusiness, board, hasMachine, missingFor, trainableNow, canAdd, floorLevel, buy, owns, quarterLevel, payouts, settle, borrow, borrowForShift, repayOf, forecast, debtOf, shareOf,
  RECRUITS, recruitPrice, TRAIN_PRICE, OPENS, isOpen, justOpened, TRAINABLE, TRAINABLE_ATTRS, robotOf, recruit, train, recruitOffers, machineOffers, crewCost,
  randomBusinessName, outOfBusiness, START_MONEY, cheapestWage, SIDE_FROM } from "./business.js";
import { headline } from "./headlines.js";
import { listRuns, saveRun, loadRun, deleteRun, tutorialSeen, markTutorialSeen, newRunId, savedAgo } from "./saves.js";
import { REP, wholePips, offerShare, pipsText, deltaText, gainOf, afterQuarter, ruined, onTheEdge } from "./reputation.js";
import { SKILL_TIER, wageOf } from "./wages.js";
import { SOUNDS, eventCues, footstepCues, createSoundPlayer } from "./sound.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const floor = $("#floor");
let game = null;
let level = LEVELS[0];
let phase = "menu";
let paused = false;
let started = false; // the clock starts on your first move
let lastFrame = performance.now();
let lastVersion = -1, lastClock = null, lastOrder = "", lastHands = "", lastList = "", lastReady = "";
const ui = { bots: {}, stations: {}, thinking: {}, bubbleTimers: {}, oopsTimers: {}, open: null };

// The thinking budget: how many thoughts a worker can spend on their own (something unexpected, or
// think() in their program). It refills slowly while the shift runs. Talking to them is free: they
// always answer you. (Smart, a bigger budget, is out until contracts bring surprises: decision 93.)
const BUDGET = { max: 3, every: 20 };
// The same problem coming back this soon after they thought about it sends them to your desk.
const REPEAT_WINDOW = 45;
// Progress lives in memory only for now (no localStorage while iterating). Every level is open.
let unlocked = LEVELS.length;
const best = {}; // best[levelId] = { time }: your fastest filled order; { left } for a quarter: the most money left
let quarter = null; // the quarter being played (quarter.js), when the level is one
let biz = null; // your business (business.js), once you've opened level 7; lives in memory like the rest

$("#backendNote").textContent = `Workers run on ${backendLabel}.`;

/**
 * After a shift with more to go: plain counts, "15 of 20 shipped, 2 shifts left." No projection:
 * a pace assumes the work goes evenly, which often isn't true (Mike, decision 72).
 */
// Signed money on screen: the sign in the UI font, whose minus reads as a minus next to the mono
// digits (JetBrains Mono draws U+2212 about as short as a hyphen).
/** Greyed-out things you can't afford say how much you're short, the same everywhere (Recruit, Buy,
 *  Train, Schedule). */
const shortNoteFor = (cost, have) => (have < cost ? `<span class="ct-short">${usd(cost - Math.floor(have))} short</span>` : "");
// Money colors (Mike, decision 82): green for money you have or earn, red for costs and losses.
const GAIN = "ct-gain", LOSS = "ct-loss";
const signed = (n) => { const t = signedText(n); return `<span class="ct-sign">${t[0]}</span>${t.slice(1)}`; };
function countsLine(counts, done, shiftsLeft) {
  const { total, now } = shippedOf(counts, done);
  return `${now} of ${total} shipped, ${shiftsLeft} ${shiftsLeft === 1 ? "shift" : "shifts"} left.`;
}

/**
 * A robot as a card: face, name, pay per shift, skills and traits, and (optionally) their blurb,
 * an action on the right (Schedule, Recruit …) and something underneath (training buttons). The
 * same everywhere a robot is listed: the crew list, Recruit, Training. `cls` sets the container's
 * look for where it sits.
 */
function robotCard(r, { cls = "", blurb = true, action = "", extra = "" } = {}) {
  return `<div class="ct-robot ${cls}">
    ${faceHTML(r)}<div class="ct-robot-info"><div><b>${r.name}</b> <span class="ct-wage">${usd(r.wage)}/shift</span></div>${skillBadges(r)}${blurb ? `<div class="ct-robot-blurb">${r.blurb}</div>` : ""}</div>
    ${action ? `<div class="ct-robot-act">${action}</div>` : ""}${extra}
  </div>`;
}

/** What an order's color looks like: a taped box, a crate, or a loose widget. */
const goodsPic = (color, loose = false) => (color === "crate" ? pic.crate() : loose ? pic.widget(color === "any" ? "red" : color) : pic.box(color === "any" ? "red" : color));
/**
 * An order ticket: a picture of what to ship and a count, the same everywhere (the floor, the end
 * cards, the board). Options: `cls`, `tip` (a tooltip), `pay` (a contract's pay, shown after the
 * count; `paid` checks it), `loose` (widgets, not boxes).
 */
function ticketHTML(color, count, { cls = "", tip = "", pay = null, paid = false, loose = false } = {}) {
  const money = pay == null ? "" : `<span class="ct-ticket-money">${paid ? CHECK : ""}${usd(pay)}</span>`;
  return `<span class="ct-ticket ${cls}" data-goods="${color}" ${tip ? `data-tooltip="${tip}"` : ""}><img src="${goodsPic(color, loose)}" alt="${color === "crate" ? "Crates" : `${color} ${loose ? "widgets" : "boxes"}`}"><span class="ct-ticket-pay">${count}</span>${money}</span>`;
}

// ---------- the web build: an OpenRouter key (decision #65) ----------
// On the web the robots think with Claude Haiku through OpenRouter, on the player's own key: sign
// in with OpenRouter, or paste a key. The key is stored where all of Mike's sites look for it.
let accessNote = "";
function renderAccess() {
  const el = $("#access");
  el.hidden = BACKEND !== "openrouter";
  if (el.hidden) return;
  const key = getKey();
  if (key) {
    el.innerHTML = `<div class="ct-access-row"><span class="ct-key-ok">${CHECK} Connected to OpenRouter</span>
      <span class="ct-or">key ending ${escapeHTML(key.slice(-4))}</span>
      <button class="ct-btn" type="button" data-forget style="margin-left:auto">Remove key</button></div>
      ${accessNote ? `<p>${accessNote}</p>` : ""}`;
    el.querySelector("[data-forget]").addEventListener("click", () => { accessNote = ""; setKey(null); });
    return;
  }
  el.innerHTML = `<p>The robots think with Claude Haiku through OpenRouter, on your own OpenRouter account. A level costs about a cent.</p>
    ${accessNote ? `<p class="is-bad">${accessNote}</p>` : ""}
    <div class="ct-access-row"><button class="ct-btn is-gold" type="button" data-signin>Sign in with OpenRouter</button>
      <span class="ct-or">or paste a key</span></div>
    <openrouter-key></openrouter-key>`;
  el.querySelector("[data-signin]").addEventListener("click", () => signIn());
}
// Started at the bottom of this file, once everything it uses is defined.
function initAccess() {
  document.addEventListener("openrouter-key-change", () => renderAccess());
  renderAccess();
  finishSignIn().then((r) => {
    if (!r) return;
    accessNote = r.status === "signed-in" ? "You're signed in. The key is saved in this browser only." : `Sign-in didn't work: ${escapeHTML(r.error)}`;
    renderAccess();
  });
}

const STATION_HINTS = {
  SUPPLY: "raw widgets",
  PAINT: "repaints a widget, wears with use",
  PACK: "3 of one color → 1 box",
  DOCK: "ship from here",
  BIN_1: "storage",
  BIN_2: "storage",
  PAINT_2: "repaints a widget, wears with use",
  ASSEMBLE: "red + blue + green → crate",
  ASSEMBLE_2: "red + blue + green → crate",
};
/** Machines with a wear meter. */
const wears = (key) => ["PAINT", "ASSEMBLE"].includes(kindOf(key));

function setPhase(p) {
  phase = p;
  document.body.dataset.phase = p;
}

// ---------- the main menu (decision 95) ----------
// Continue (the newest saved run), New Run, Load (more than one run on file) and Tutorial. Level
// select is gone; tests open a level with ct.level(n) or ?level=n.

const TRASH = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`;
/** What a saved run shows: its quarter, funds and reputation, as they'll be when you continue. */
const runFacts = (run) => ({ quarter: run.biz.quarters + 1, funds: Math.floor(run.play && !run.play.over ? run.play.quarter.money : run.biz.money), rep: run.biz.rep ?? REP.max });
const menuCard = (go, img, title, line, tip = "") => `<button class="ct-menu-card" data-menu="${go}" ${tip ? `data-tooltip="${tip}"` : ""}><img src="${img}" alt=""><span><span class="ct-menu-title">${title}</span><span class="ct-menu-line">${line}</span></span></button>`;

function renderMenu() {
  const runs = listRuns(), last = runs[0];
  const f = last && runFacts(last);
  $("#menuCards").innerHTML = [
    last && menuCard("continue", pic.truck(), "Continue", `${escapeHTML(last.name)}, quarter ${f.quarter}, ${usd(f.funds)}`,
      `${escapeHTML(last.owner)}'s run: reputation ${pipsText(f.rep)} of 3, saved ${savedAgo(last.savedAt).toLowerCase()}`),
    menuCard("new", pic.you(), "New Run", `You start with ${usd(START_MONEY)} and nobody else.`),
    runs.length > 1 && menuCard("load", pic.crate(), "Load a Run", `${runs.length} businesses on file.`),
    menuCard("tutorial", pic.robot(CANDIDATES[0]), "Tutorial", "Walk, pack, instruct a robot, paint."),
  ].filter(Boolean).join("");
  $$("#menuCards [data-menu]").forEach((b) => b.addEventListener("click", () => {
    const go = b.dataset.menu;
    logEvent(null, "menu_pick", { go });
    if (go === "continue") resumeRun(listRuns()[0]);
    else if (go === "new") newRun();
    else if (go === "load") openLoad();
    else startTutorial("menu");
  }));
}

function showMenu() {
  saveNow(); // leaving a run keeps it on file; Continue brings it back
  logEvent(null, "menu");
  setPhase("menu");
  paused = false;
  biz = null; playOffers = null; restoredCrew = null; tutorial = null;
  renderMenu();
  for (const id of ["endScreen", "pauseScreen", "boardScreen", "licenseScreen", "gameoverScreen", "loadScreen"]) $(`#${id}`).classList.add("is-hidden");
  $("#lenderSlip").hidden = true;
  $("#lessonBar").hidden = true;
  document.body.classList.remove("is-quiet");
  $("#startScreen").classList.remove("is-hidden");
  showDemo("menu");
}

// ---------- what the 3D view shows ----------
let demo = null; // the crew at work behind the menu (demo.js)
/** Behind the menu and the filing cabinet: a factory that's already running. */
function showDemo(shot, now = false) {
  demo ??= demoGame();
  applyLayout(DEMO_LEVEL.positions);
  setNight(false);
  scene.factory.hidePeople = false;
  if (scene.factory.s !== demo) scene.show(demo, DEMO_LEVEL, { name: listRuns()[0]?.name });
  scene.aim(shot, now);
}
/** Behind the license and the board: your own floor, with nobody on it. */
function showOwnFloor(shot) {
  setNight(false);
  const L = { ...BUSINESS, ...floorLevel(biz) };
  scene.show(newGame(L, []), L, { name: biz.name, owner: biz.owner });
  scene.factory.hidePeople = true;
  scene.aim(shot);
}
/** Every second shift of a quarter is a night shift. Only the look changes. */
function setNight(on) {
  document.body.classList.toggle("night", on);
  scene.night(on);
}

/** New Run: the first one plays the tutorial first (with Skip Tutorial), after that the license. */
function newRun() {
  if (!tutorialSeen()) return startTutorial("new");
  logEvent(null, "new_run");
  biz = null; playOffers = null; restoredCrew = null; tutorial = null;
  openBoard(); // a new business starts on its license
}

// ---------- the tutorial: levels 1 to 4, a lesson each (decision 95) ----------
const LESSONS = LEVELS.filter((L) => L.lesson);
let tutorial = null; // { from: "new" | "menu" } while you're in it

function startTutorial(from) {
  tutorial = { from };
  logEvent(null, "tutorial", { from });
  $("#startScreen").classList.add("is-hidden");
  openLevel(LESSONS[0]);
}
/** Finished or skipped: remembered, then on to the license (a first New Run) or back to the menu. */
function endTutorial(how) {
  const from = tutorial?.from;
  logEvent(null, "tutorial_end", { how, lesson: level.id });
  markTutorialSeen();
  tutorial = null;
  $("#lessonBar").hidden = true;
  if (from === "new") newRun(); else showMenu();
}
$("#skipTutorial").addEventListener("click", () => endTutorial("skip"));
function showLesson(L) {
  const i = tutorial ? LESSONS.indexOf(L) : -1;
  $("#lessonBar").hidden = i < 0;
  if (i >= 0) $("#lessonOf").innerHTML = `Lesson <b>${i + 1} of ${LESSONS.length}</b> · ${escapeHTML(L.name)}`;
}

// ---------- saves (decision 95): the run saves itself; Continue and Load bring it back ----------
let playOffers = null; // the contracts of the quarter in progress, null between quarters
let endState = null; // what Continue resumes from while a shift's end card is up
let restoredCrew = null; // the crew from a save, for the next shift laid out

/** The crew's instructions and conversations, as a save keeps them. */
const crewState = () => game?.level?.contracts ? game.workers.map(robotState) : restoredCrew;
/** One robot's instructions and conversation. `unread`: they were still reading when this was kept. */
const robotState = (w) => ({ id: w.id, hire: w.hire, orders: w.orders, scope: w.scope, compileError: w.compileError, misfit: w.misfit, floor: w.floor, unread: !!w.compiling,
  memory: w.memory, ast: w.ast, log: (w.log ?? []).slice(-60), seen: Math.max(0, (w.seen ?? 0) - Math.max(0, (w.log?.length ?? 0) - 60)) });
/** Give a robot on the floor what was kept of them. */
function restoreRobot(w, old) {
  Object.assign(w, { orders: old.orders, scope: old.scope, compileError: old.compileError, misfit: old.misfit, floor: old.floor, unread: old.unread, memory: old.memory, draft: null });
  if (old.ast && !old.compileError) setProgram(game, w, old.ast);
  w.log = old.log ?? [];
  w.seen = old.seen;
}
/** The quarter in progress, as Continue should find it: the start of the shift to play next. */
function playState() {
  if (!playOffers || !quarter || !level?.contracts) return null;
  if (phase === "end") return endState;
  const q = phase === "run" ? { ...quarter, money: quarter.start.money, done: [...quarter.start.done] } : { ...quarter, done: [...quarter.done] };
  q.start = { money: q.money, done: [...q.done] };
  return { offers: playOffers, quarter: q, over: false };
}
function saveNow() {
  if (!biz?.owner || outOfBusiness(biz, CANDIDATES)) return;
  biz.id ??= newRunId();
  saveRun({ id: biz.id, name: biz.name, owner: biz.owner, savedAt: Date.now(), biz, play: playState(), crew: crewState() });
}
addEventListener("pagehide", () => saveNow());
document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && saveNow());

/** Pick a saved run back up: at the board, or at the start of the shift it was on. */
function resumeRun(run) {
  if (!run) return;
  logEvent(null, "load_run", { business: run.name, quarter: run.biz.quarters + 1, play: !!run.play });
  tutorial = null;
  biz = run.biz; restoredCrew = run.crew ?? null; playOffers = null;
  $("#loadScreen").classList.add("is-hidden");
  if (!run.play) return openBoard();
  const L = quarterLevel(BUSINESS, biz, run.play.offers, CANDIDATES);
  // Left on the quarter's last card: it ends the way it would have.
  if (run.play.over) { settle(biz, L.contracts, run.play.quarter.done, run.play.quarter.money); return openBoard(); }
  playOffers = run.play.offers;
  phase = "menu"; started = false;
  openLevel(L, { resume: run.play.quarter });
}

// ---------- Load: the filing cabinet ----------
function fileHTML(run, asking) {
  const f = runFacts(run), name = escapeHTML(run.name), owner = escapeHTML(run.owner);
  const body = asking
    ? `<div class="ct-file-ask"><b>Delete this run?</b><p>${name} closes for good. There's no getting it back.</p></div>
       <div class="ct-file-btns is-confirm"><button class="ct-btn is-delete" data-del>Delete</button><button class="ct-btn is-quiet is-keep" data-keep>Keep</button></div>`
    : `<dl class="ct-file-rows"><dt>Quarter</dt><dd>${f.quarter}</dd><dt>${WORDS.funds}</dt><dd class="is-money">${usd(f.funds)}</dd>
       <dt>Reputation</dt><dd>${piesHTML(f.rep)}</dd><dt>Last saved</dt><dd>${savedAgo(run.savedAt)}</dd></dl>
       <div class="ct-file-btns"><button class="ct-btn is-gold" data-go>Continue</button><button class="ct-btn is-quiet ct-file-trash" data-trash aria-label="Delete" data-tooltip="Delete">${TRASH}</button></div>`;
  // Only the business name shortens on the tab; the owner always shows (Pam).
  return `<div class="ct-file-tab"><span class="n">${name}</span><span class="o">, ${owner}</span></div><div class="ct-file-folder"><div class="ct-file-paper">
    <div class="ct-file-name">${name}</div><div class="ct-file-owner">${owner}</div>${body}</div></div>`;
}
let asking = null; // the run whose Delete is being confirmed
function renderLoad() {
  const runs = listRuns();
  if (!runs.length) return showMenu();
  $("#drawer").innerHTML = runs.map((r) => `<div class="ct-file" data-run="${escapeHTML(r.id)}">${fileHTML(r, r.id === asking)}</div>`).join("");
  $$("#drawer .ct-file").forEach((el) => {
    const run = runs.find((r) => r.id === el.dataset.run);
    el.querySelector("[data-go]")?.addEventListener("click", () => resumeRun(loadRun(run.id)));
    el.querySelector("[data-trash]")?.addEventListener("click", () => { asking = run.id; renderLoad(); });
    el.querySelector("[data-keep]")?.addEventListener("click", () => { asking = null; renderLoad(); });
    el.querySelector("[data-del]")?.addEventListener("click", () => shred(el, run));
  });
}
function openLoad() {
  asking = null;
  logEvent(null, "load_open", { runs: listRuns().length });
  $("#startScreen").classList.add("is-hidden");
  scene.aim("load");
  renderLoad();
  $("#loadScreen").classList.remove("is-hidden");
}
$("#loadBack").addEventListener("click", () => showMenu());

// Delete shreds the file: a shredder slides under it, the paper feeds down into it and comes out
// below in strips that curl away; then the file is gone and the drawer closes the gap.
const SHRED = { strips: 20, wait: 250, feed: 1300, close: 350 };
function shred(el, run) {
  if (el.classList.contains("is-shredding")) return;
  asking = null;
  logEvent(null, "delete_run", { business: run.name, quarter: run.biz.quarters + 1 });
  deleteRun(run.id);
  // What goes through is the file itself, not the question.
  el.innerHTML = fileHTML(run, false);
  const folder = el.querySelector(".ct-file-folder"), paper = folder.querySelector(".ct-file-paper");
  const copy = () => { const c = paper.cloneNode(true); c.style.height = `${paper.offsetHeight}px`; return c; };
  const whole = document.createElement("div");
  whole.className = "ct-shred-whole";
  whole.append(copy());
  const strips = document.createElement("div");
  strips.className = "ct-shred-strips";
  // Each strip is its own shred of paper (Mike, 2026-12-04: "actual independent shreds of paper",
  // "not be so parallel", "thinner"): the clip sits on the strip's own paper, so it can lean, sway
  // and drift without being cut to a column, and each one comes out at its own speed.
  const jitter = (i, k) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x) - 0.5; }; // -0.5..0.5, fixed per strip
  for (let i = 0; i < SHRED.strips; i++) {
    const s = document.createElement("div"), w = 100 / SHRED.strips;
    s.className = "ct-shred-strip";
    const c = copy();
    c.style.clipPath = `inset(0 ${100 - (i + 1) * w + 0.25}% 0 ${i * w + 0.25}%)`;
    c.style.transformOrigin = `${(i + 0.5) * w}% 0`;
    const side = i - (SHRED.strips - 1) / 2;
    c.style.setProperty("--dx", `${side * 4 + jitter(i, 1) * 26}px`);
    c.style.setProperty("--rot", `${side * 1.4 + jitter(i, 2) * 22}deg`);
    c.style.setProperty("--sway", `${jitter(i, 3) * 18}px`);
    c.style.setProperty("--drop", `${20 + (jitter(i, 4) + 0.5) * 40}px`);
    s.style.setProperty("--wait", `${SHRED.wait + (jitter(i, 5) + 0.5) * 160}ms`);
    s.style.setProperty("--feed", `${SHRED.feed * (1 + jitter(i, 6) * 0.25)}ms`);
    s.append(c);
    strips.append(s);
  }
  const shredder = document.createElement("div");
  shredder.className = "ct-shredder";
  for (const x of [whole]) { x.style.setProperty("--wait", `${SHRED.wait}ms`); x.style.setProperty("--feed", `${SHRED.feed}ms`); }
  // Drawn over the page, so the strips can fall past the drawer's edge.
  const fx = document.createElement("div"), r = folder.getBoundingClientRect();
  fx.className = "ct-shred-fx";
  Object.assign(fx.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  fx.append(whole, strips, shredder);
  document.body.append(fx);
  el.classList.add("is-shredding");
  hear([{ sound: "putdown", x: 50 }]);
  setTimeout(() => {
    el.classList.add("is-gone");
    fx.classList.add("is-done");
    setTimeout(() => { fx.remove(); renderLoad(); }, SHRED.close);
  }, SHRED.wait + SHRED.feed * 1.2);
}

/** Open level `n` straight away (tests, ?level=n): the business's level opens its board. */
function openLevelById(n) {
  const L = LEVELS.find((L) => L.id === n);
  if (!L) return;
  $("#startScreen").classList.add("is-hidden");
  if (L.business) openBoard(); else openLevel(L);
}

// ---------- building the floor ----------

// Everything on the floor is drawn in 3D (scene.js). What you can click, drag, point at or read there
// is an ordinary element laid over it, and placeFloor() keeps each one where its 3D thing is.

/** The element for someone on the floor: their name, and whatever pops up over them. */
function makeBot(id, name, isYou) {
  const bot = document.createElement("div");
  bot.className = "ct-bot" + (isYou ? " is-you" : "");
  bot.innerHTML = `<div class="ct-bot-under"><div class="ct-bot-name">${name}</div><div class="ct-bot-bar"><i></i></div></div>`;
  floor.append(bot);
  ui.bots[id] = bot;
  return bot;
}
const underBot = (id) => ui.bots[id]?.querySelector(".ct-bot-under");

/** A station's element: its name, how full it is, and a spot on each thing in it that you can pick up. */
function stationEl(key) {
  const el = document.createElement("div");
  el.className = "ct-st";
  el.dataset.key = key;
  el.dataset.cap = ["PACK", "PAINT", "BIN", "ASSEMBLE"].includes(kindOf(key)) ? capOf(level, key) : "";
  el.innerHTML = `<div class="ct-st-label ct-sr">${STATIONS[key].label}</div><div class="ct-st-items"></div>`;
  return el;
}
/** What pointing at a station says: what it's for, how full it is, how worn it is. */
function stationTip(key) {
  if (key === "SUPPLY") return "Supply: raw widgets. Take as many as you like; it never runs out.";
  const hint = key === "DOCK" ? (level.ship === "widgets" ? "ship widgets here" : "ship boxes here") : STATION_HINTS[key];
  const n = capOf(level, key), full = ["PACK", "PAINT", "BIN", "ASSEMBLE"].includes(kindOf(key)) ? `. ${game.stations[key].length} of ${n} places used` : "";
  const wear = wears(key) ? `. ${Math.round(game.wear[key])}% worn; at 100% it stops until you or a robot with Repair services it` : "";
  return `${STATIONS[key].label}: ${hint}${full}${wear}.`;
}

function buildFloor() {
  floor.querySelectorAll(".ct-st, .ct-desk, .ct-bot, .ct-float").forEach((el) => el.remove());
  ui.stations = {}; ui.bots = {};
  for (const key of level.stations) floor.append(ui.stations[key] = stationEl(key));
  const desk = ui.desk = document.createElement("div");
  desk.className = "ct-desk";
  desk.innerHTML = `<span class="ct-sr">Your desk</span>`;
  floor.append(desk);
  makeBot("you", "You", true);
  for (const w of game.workers) makeBot(w.id, w.hire.name, false).addEventListener("click", (e) => { e.stopPropagation(); focusCard(w); });
  lastVersion = -1;
}

/** Put an element over `r` (screen px), touching the page only when it moved. */
function put(el, r, z) {
  const sig = `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)},${z}`;
  if (el._put === sig) return;
  el._put = sig;
  Object.assign(el.style, { left: `${Math.round(r.x)}px`, top: `${Math.round(r.y)}px`, width: `${Math.round(r.w)}px`, height: `${Math.round(r.h)}px`, zIndex: z });
}
const layer = (z) => 100 + Math.round(z * 10); // nearer the camera is on top
/** Every element on the floor goes where its 3D thing is on the screen now. */
function placeFloor() {
  for (const [key, el] of Object.entries(ui.stations)) {
    const r = scene.machine(key);
    if (!r) continue;
    const y = Math.min(r.top, r.y); // its sign counts as part of it
    put(el, { x: r.x, y, w: r.w, h: r.y + r.h - y }, layer(r.z));
    for (const spot of el.querySelectorAll("[data-pick]")) {
      const i = scene.item(+spot.dataset.id);
      if (i) put(spot, { x: i.x - r.x - i.r, y: i.y - y - i.r, w: i.r * 2, h: i.r * 2 }, 1);
    }
  }
  if (ui.desk) put(ui.desk, scene.desk(), 60);
  for (const [id, el] of Object.entries(ui.bots)) {
    const r = scene.person(id), b = scene.factory.bots.get(id);
    if (!r) continue;
    put(el, r, layer(r.z) + 3);
    b.mark = ui.thinking[id] ? "?" : null;
  }
  scene.factory.sel = phase === "plan" || phase === "run" ? ui.open : null;
  if (editing) $$("#slots .ct-slot").forEach((el, i) => put(el, scene.slot(i), 1));
  placeSwapHint();
  placeActions();
}
/** What you can do where you're standing sits beside you, in the aisle, so it covers neither the
 *  machine you're at nor what's on it, and as little as it can of the next one. That machine's tooltip stays away too. */
function placeActions() {
  const acts = $("#hands .ct-hands-acts");
  const here = acts && phase === "run" ? game.player.station : null;
  for (const [key, el] of Object.entries(ui.stations)) {
    if (el.classList.contains("is-quick") || editing) continue;
    if (key === here) { delete el.dataset.tooltip; continue; }
    const tip = stationTip(key);
    if (el.dataset.tooltip !== tip) el.dataset.tooltip = tip;
  }
  const r = acts && scene.person("you");
  if (!r) return;
  const w = acts.offsetWidth, right = $(".ct-side").getBoundingClientRect().left || innerWidth;
  const h = acts.offsetHeight, beside = r.x + r.w + 12;
  const x = beside + w <= right - 12 ? beside : Math.max(12, r.x - w - 12);
  const bottom = ($(".ct-dock").getBoundingClientRect().top || innerHeight) - 8;
  const y = Math.max(84, Math.min(bottom - h, r.y + r.h - 24 - h / 2));
  acts.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

/** The spots on a station's things: click one to walk there and pick that up. */
const picksHTML = (items) => items.filter((it) => !it.building).map((it) => `<span data-id="${it.id}" data-pick="${it.kind === "widget" ? it.color : it.kind}"></span>`).join("");

// ---------- moving yourself ----------

// Click a station to walk there; click something in it to walk there and pick that up; click the
// floor to walk to that spot.
floor.addEventListener("click", (e) => {
  if (editing || performance.now() < quietClicksUntil) return;
  if (phase === "plan") { nudgeStart("floor"); return; }
  if (phase !== "run" || paused || !game || game.over) return;
  const pick = e.target.closest("[data-pick]");
  const st = e.target.closest(".ct-st");
  const p = game.player;
  if (st) {
    const then = pick ? (pick.dataset.pick === "box" ? { action: "pickUp", box: true } : pick.dataset.pick === "crate" ? { action: "pickUp", crate: true } : { action: "pickUp", color: pick.dataset.pick }) : null;
    logEvent(game.t, "you", { go: st.dataset.key, then });
    playerGo(game, st.dataset.key, then);
    return;
  }
  if (e.target.closest(".ct-bot, .ct-desk")) return;
  const { x, y } = scene.floorAt(e.clientX, e.clientY);
  if (x < 0 || x > 100 || y < 0 || y > 64) return; // outside the building
  playerWalkTo(game, x, y);
});

const keysDown = new Set();
const typing = (e) => e.target.closest?.("input, textarea, select");
function steerFromKeys() {
  const has = (...ks) => ks.some((k) => keysDown.has(k));
  const vx = (has("d", "arrowright") ? 1 : 0) - (has("a", "arrowleft") ? 1 : 0);
  const vy = (has("s", "arrowdown") ? 1 : 0) - (has("w", "arrowup") ? 1 : 0);
  if (game) playerSteer(game, vx, vy);
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && phase === "run" && !game.over) { setPaused(!paused); return; }
  if (phase === "plan" && !typing(e) && /^(w|a|s|d|arrow.*| )$/.test(e.key.toLowerCase())) { e.preventDefault(); nudgeStart("key"); return; }
  if (phase !== "run" || paused || typing(e) || e.metaKey || e.ctrlKey) return;
  const key = e.key.toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
    e.preventDefault();
    keysDown.add(key); steerFromKeys();
  } else if (key === " " || /^[1-9]$/.test(key)) {
    e.preventDefault();
    const acts = playerActions();
    const act = (key === " " ? acts[0] : acts[+key - 1]);
    if (act?.disabled) return;
    if (act) doAct(act);
  }
});
document.addEventListener("keyup", (e) => { keysDown.delete(e.key.toLowerCase()); steerFromKeys(); });
window.addEventListener("blur", () => { keysDown.clear(); steerFromKeys(); });

/** The Start button: the clock starts, you and your crew start moving, hiring closes. */
function begin({ force = false } = {}) {
  if (started || phase !== "plan") return;
  if (!force && startBlocker()) { nudgeStart("start"); return; }
  if (editing) closeEditor();
  slipAt = null; renderSlip(); // no loans once the shift runs
  // Something you bought and didn't place or set aside goes into the nearest free slot (Mark's spec).
  if (onBusinessFloor() && biz.floor.fresh?.length) {
    const placed = placeLeftovers(biz.floor);
    if (placed.length) { logEvent(0, "floor_auto", { placed, at: { ...biz.floor.at } }); relayout(); }
  }
  started = true;
  setPhase("run");
  markMovable();
  // The crew is paid their flat rate for the shift as it starts.
  if (quarter) payShift(quarter, game);
  else game.laborCost = payroll();
  lastSnap = -1e9;
  logEvent(0, "start", { crew: crewSummary() });
  if (level.contracts) saveNow();
  hear([{ sound: "whistle", x: 50 }]);
  keepTyped();
  buildCrew(); // drop the Let go buttons and the Hire row
  renderHands(); // the bottom bar at its shift height, so the camera makes room for it
  scene.aim("floor");
}
$("#goBtn").addEventListener("click", () => begin());
// In a quarter, the budget has to cover the crew's pay for the shift before it starts.
const payroll = () => shiftPayroll(game.workers.map((w) => w.hire));
const cantPay = () => !!quarter && payroll() > quarter.money;
const cantAfford = (c) => !!quarter && payroll() + c.wage > quarter.money;
/** Why Start can't be pressed yet, in words (null when it can). One rule: on a crew level someone
 *  has to be scheduled, everyone scheduled has to be Ready, and the budget has to cover them. */
const names = (ws) => ws.map((w) => w.hire.name).join(" and ");
function startBlocker() {
  if (cantPay()) return `This crew costs ${usd(payroll())} and you have ${money(quarter.money)}. ${WORDS.takeSomeoneOff} to start.`;
  if (!game.workers.length) {
    // Too broke for even your cheapest robot: you can still work the shift alone (Mark: being broke
    // flows into missed contracts, and reputation, instead of a separate ending).
    const broke = cheapestOnRoster()?.wage > quarter?.money;
    return level.pool.length && !broke ? `${WORDS.schedule} your crew for this shift and give them instructions first.` : null;
  }
  const notReady = game.workers.filter((w) => cardState(w)[0] !== "Ready");
  if (!notReady.length) return null;
  const busy = notReady.filter((w) => cardState(w)[1] === "is-busy");
  if (busy.length) return `Waiting for ${names(busy)} to finish ${busy.length === 1 ? cardState(busy[0])[0].toLowerCase() : "reading and thinking"}.`;
  return `Not everyone is ready: ${notReady.map((w) => `${w.hire.name} ${cardState(w)[0].toLowerCase()}`).join(", ")}.`;
}
// Next to Start: who's ready, who's still reading, who can't do theirs. Start waits for the readers.
/** In a quarter, the cheapest robot you could put on the shift (null outside one). */
const cheapestOnRoster = () => (quarter && level.roster ? Object.values(level.roster).reduce((a, r) => (!a || r.wage < a.wage ? r : a), null) : null);
function renderReady() {
  if (phase !== "plan") return;
  const short = cantPay();
  const blocker = startBlocker();
  const sig = game.workers.map((w) => `${w.id}:${cardState(w)[0]}`).join() + blocker + (quarter ? `${payroll()}/${quarter.money}` : "");
  if (sig === lastReady) return;
  lastReady = sig;
  renderFloorEdit(); // Edit floor waits while anyone is still reading
  renderShiftCost(short);
  $("#goBtn").disabled = !!blocker;
  $("#goBtn").dataset.tooltip = blocker || "";
  const el = $("#crewReady");
  if (short) {
    el.innerHTML = shortHTML(blocker);
    bindLenders();
    return;
  }
  if (!game.workers.length) {
    const cheapest = cheapestOnRoster();
    el.innerHTML = cheapest && cheapest.wage > quarter.money ? shortHTML(aloneLine(cheapest.name, cheapest.wage, quarter.money))
      : level.pool.length ? `<span class="ct-planbar-note">${WORDS.schedule} your crew for this shift and give them instructions first. Start begins the clock; the schedule is set then.</span>` : "";
    bindLenders();
    return;
  }
  // Robots in the same state share one line: "Pip, Vex need instructions".
  const groups = new Map();
  for (const w of game.workers) {
    const [st, cls] = cardState(w), key = `${cls} ${st}`;
    if (!groups.has(key)) groups.set(key, { st: st.toLowerCase(), cls, crew: [] });
    groups.get(key).crew.push(w.hire);
  }
  el.innerHTML = [...groups.values()].map(({ st, cls, crew }) => {
    const text = crew.length > 1 ? st.replace(/^needs /, "need ") : st;
    return `<span class="ct-ready ${cls}"><span class="ct-ready-faces">${crew.map((h) => faceHTML(h)).join("")}</span><span><b>${crew.map((h) => h.name).join(", ")}</b> ${cls === "is-busy" ? busyHTML(text) : text}</span></span>`;
  }).join("");
}
/** Short of the crew's pay before a shift of your business: the lender leans in beside the line that
 *  says so, with the same loans as on the board. Never once the shift runs. */
const shortHTML = (line) => `<span class="ct-planbar-note is-bad">${line.replace(". ", ".<br> ")}</span>${level.contracts && biz ? lenderPeekHTML() : ""}`;
/** By Start, in a quarter: this shift's crew pay, the budget after it, and whether shifts like it
 *  cover the rest of the quarter. Updates as robots go on or off the shift (Pam's plan, decision 71). */
function renderShiftCost(short) {
  const el = $("#shiftCost");
  const p = payroll();
  el.hidden = !quarter || short || !p;
  if (el.hidden) return;
  const c = shiftCost(quarter.money, p, quarter.shift, level.quarter.shifts);
  el.innerHTML = `This shift <b class="ct-loss">${usd(c.pay)}</b> <i>·</i> funds after <b class="${c.covers ? "" : "is-plain"}">${money(c.after)}</b> <i>·</i> `
    + (c.covers ? (quarter.shift >= level.quarter.shifts ? "the last shift" : "covers the rest of the quarter") : `<span class="is-bad">short for shift ${c.shortAt}</span>`);
}
/** Wiggle Start: you tried to move (a click on the floor, a movement key) or pressed Start before the
 *  shift could begin. Only a real blocker logs start_blocked, always with its reason; moving before
 *  Start when nothing blocks it is a start_nudge (Mike's log, 2026-12-04, had start_blocked with no why). */
function nudgeStart(via) {
  const why = startBlocker();
  logEvent(null, why ? "start_blocked" : "start_nudge", why ? { why, via } : { via });
  const b = $("#goBtn");
  b.classList.remove("is-nudged"); void b.offsetWidth; b.classList.add("is-nudged");
}

function doAct(act) {
  logEvent(game.t, "you", { action: act.a });
  playerDo(game, act.a);
  lastVersion = -1;
}

/** Colors worth painting a widget that's `color` now: the ones the order still needs, else any other. */
function paintChoices(color) {
  const needed = (c) => game.order.some((l) => l.done < l.count && (l.color === c || (l.color === "crate" && CRATE.includes(c))));
  const others = COLORS.filter((c) => c !== color);
  return others.some(needed) ? others.filter(needed) : others;
}

// What you can do where you're standing, best guess first (Space does the first one).
function playerActions() {
  const p = game.player, st = p.station;
  if (!st || p.act) return []; // not at a station, walking, or busy
  const items = game.stations[st];
  const acts = [];
  const kind = kindOf(st);
  if (p.holding) {
    if (kind === "PAINT" && p.holding.kind === "widget") {
      // Only the colors the order still needs (Mike: on the green level, blue came first). If it
      // needs none, every other color, so you can still paint.
      if (game.wear[st] < 100) for (const c of paintChoices(p.holding.color)) acts.push({ label: `Paint ${c}`, a: { action: "paint", color: c } });
    }
    const canDrop = st === "DOCK" ? (level.ship === "widgets" || p.holding.kind !== "widget") : kind === "ASSEMBLE" ? p.holding.kind === "box" : true;
    // At the paint machine painting comes first (Space); everywhere else putting it down does.
    const drop = { label: st === "DOCK" ? "Ship it" : "Put down", a: { action: "putDown" } };
    if (canDrop) kind === "PAINT" ? acts.push(drop) : acts.unshift(drop);
  } else {
    if (kind === "ASSEMBLE") {
      const has = (c) => items.some((i) => i.kind === "box" && !i.building && i.colors.every((x) => x === c));
      if (CRATE.every(has)) acts.push({ label: "Assemble a crate", a: { action: "assemble" } });
      if (items.some((i) => i.kind === "crate" && !i.building)) acts.push({ label: "Pick up crate", a: { action: "pickUp", crate: true } });
      for (const c of CRATE) if (has(c)) acts.push({ label: `Pick up ${c} box`, a: { action: "pickUp", box: true, color: c } });
    }
    if (kind === "BIN") for (const c of COLORS) if (items.some((i) => i.kind === "box" && !i.building && i.colors.every((x) => x === c))) acts.push({ label: `Pick up ${c} box`, a: { action: "pickUp", box: true, color: c } });
    if (kind === "PACK") {
      // One button per color there are 3 of: a box is one color, wherever the widgets sit. The
      // colors the order still needs come first.
      const needed = (c) => game.order.some((l) => l.done < l.count && (l.color === c || l.color === "any"));
      const ready = COLORS.filter((c) => items.filter((i) => i.kind === "widget" && i.color === c).length >= 3);
      for (const c of [...ready.filter(needed), ...ready.filter((c) => !needed(c))]) acts.push({ label: `Pack ${c}`, a: { action: "pack", color: c } });
      if (items.some((i) => i.kind === "box" && !i.building)) acts.push({ label: "Pick up box", a: { action: "pickUp", box: true } });
    }
    for (const c of COLORS) if (items.some((i) => i.kind === "widget" && i.color === c)) acts.push({ label: `Pick up ${c}`, a: { action: "pickUp", color: c } });
  }
  if (wears(st) && game.wear[st] > 0) {
    const worn = game.wear[st] >= 100;
    const act = { label: worn ? "Service the machine" : `Service (${Math.round(game.wear[st])}% worn)`, a: { action: "service" } };
    worn ? acts.unshift(act) : acts.push(act);
  }
  return acts;
}

function renderHands() {
  const p = game.player;
  const busy = p.act && p.act.kind !== "moveTo" && p.act.kind !== "walkTo";
  const acts = playerActions();
  const where = p.station ? STATIONS[p.station].label : null;
  const holding = p.holding ? (p.holding.kind === "widget" ? `a ${p.holding.color} widget` : `a ${p.holding.kind}`) : "nothing";
  const sig = `${p.station}|${holding}|${busy}|${acts.map((a) => a.label).join(",")}`;
  if (sig === lastHands) return;
  lastHands = sig;
  const head = `<span class="ct-hands-where"><b>You</b>${where ? ` at ${where}` : ""}, holding ${holding}</span>`;
  let body = "", note = "";
  if (busy) note = "Working…";
  else if (acts.length) body = acts.map((a, i) => `<button class="ct-btn ${i === 0 && !a.disabled ? "is-gold" : "is-white"}" type="button" data-act="${i}" ${a.disabled ? "disabled" : ""}>${a.label}${a.disabled ? "" : `<kbd>${i === 0 ? "Space" : i + 1}</kbd>`}</button>`).join("");
  else if (!where) note = "Walk to a station: click it, or use WASD / arrow keys.";
  else note = "Nothing to do here right now.";
  $("#hands").innerHTML = `<span class="ct-pill ct-hands-pill"><img src="${pic.you()}" alt=""><span>${head}${note ? `<span class="ct-hands-note">${note}</span>` : ""}</span></span>${body ? `<span class="ct-hands-acts">${body}</span>` : ""}`;
  placeActions();
  $("#hands").querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", () => {
    const act = playerActions()[+b.dataset.act];
    if (act && !act.disabled) doAct(act);
  }));
}

// ---------- hiring ----------

// "No skills" only when there's nothing else to show: a robot with a trait shows the trait.
const skillBadges = (h) => `<div class="ct-skills">${h.skills.length
  ? h.skills.map((k) => `<span class="ct-skill" data-tooltip="${SKILLS[k].label}: ${SKILLS[k].tip}"><img src="${pic.tool(k)}" alt="">${SKILLS[k].label}</span>`).join("")
  : h.attributes?.length ? "" : `<span class="ct-skill is-none" data-tooltip="No skills: carries things between stations, but can't pack, paint or repair.">No skills</span>`}${
  (h.attributes ?? []).map((k) => `<span class="ct-skill is-attr" data-tooltip="${ATTRIBUTES[k].label}: ${ATTRIBUTES[k].tip}">${ATTRIBUTES[k].label}</span>`).join("")}</div>`;

// Shop cards keep a robot's tags on one row: what doesn't fit folds into a "+N" tag that lists them.
function fitTags(row) {
  const tags = [...row.querySelectorAll(".ct-skill")];
  if (row.scrollWidth <= row.clientWidth) return;
  const more = document.createElement("span");
  more.className = "ct-skill is-more";
  row.append(more);
  const hidden = [];
  while (tags.length > 1 && row.scrollWidth > row.clientWidth) {
    const t = tags.pop();
    t.hidden = true;
    hidden.unshift(t.textContent);
    more.textContent = `+${hidden.length}`;
  }
  more.dataset.tooltip = `Also: ${hidden.join(", ")}`;
}

// A robot as this level has them: your business's crew can have trained skills (business.js).
const candidate = (id) => level.roster?.[id] ?? CANDIDATES.find((c) => c.id === id);
function hire(id) {
  const c = candidate(id);
  if (started) return;
  if (cantAfford(c)) return;
  keepTyped();
  const w = addWorker(game, c);
  logEvent(null, "hire", { worker: id });
  // Taken off a shift earlier in this run: they come back with their instructions and conversation.
  const kept = level.contracts && biz?.offShift?.[id];
  if (kept) {
    delete biz.offShift[id];
    restoreRobot(w, kept);
    const newQuarter = kept.quarter !== biz.quarters;
    if (w.log.length) logLine(w, "sys", newQuarter ? "New quarter" : WORDS.backOnShift, "divider");
    checkCrew([w], { newQuarter });
  }
  rebuildCrew();
  openChat(w.id);
}
function fire(id) {
  if (started) return;
  keepTyped();
  const w = worker(id);
  // Their instructions and conversation stay with your business, for the next time they're on.
  if (level.contracts && biz && w) (biz.offShift ??= {})[id] = { ...robotState(w), quarter: biz.quarters };
  removeWorker(game, id);
  logEvent(null, "fire", { worker: id });
  ui.open = null;
  rebuildCrew();
  if (level.contracts) saveNow();
}
function rebuildCrew() {
  buildFloor();
  buildCrew();
}

// ---------- the crew list and the open chat ----------
// Like a messages app: one row per worker (face, name, status, their last line, a dot for anything
// unread) and the open conversation under it. Clicking a row or a robot on the floor opens theirs.
// The people you can hire are in the same list, under the crew, until the shift starts. On a phone the sidebar shows the
// list or one chat, with a Back button.

const CHEVRON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BACK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const openCandidates = () => level.pool.map(candidate).filter((c) => !game.workers.some((w) => w.id === c.id));
const canHire = () => !started && level.pool.length > 0;
// You put robots on a shift and take them off it, never hire or fire (words.js, decision #58).
const words = () => ({ hire: WORDS.schedule, fire: WORDS.offShift });

// Called after hiring, firing, a new shift or Start: pick what's open and draw everything fresh.
function buildCrew() {
  const open = worker(ui.open) && ui.open !== "you" ? ui.open : null;
  ui.open = open ?? game.workers[0]?.id ?? null;
  lastList = "";
  buildChat();
  // Working alone: no crew to list once the shift runs, and nobody to yell to.
  $(".ct-side").hidden = !game.workers.length && !canHire();
  $("#yellForm").hidden = !game.workers.length;
}

/** Open a worker's conversation, saving what you'd typed in the one you leave. */
function openChat(id, { focus = true } = {}) {
  if (ui.open !== id) logEvent(clockT(), "chat_open", { worker: id });
  keepTyped();
  ui.open = id;
  lastList = "";
  buildChat();
  $(".ct-side").classList.add("is-chat");
  const w = worker(id);
  if (w) highlight(w);
  if (focus) $("#chat textarea")?.focus({ preventScroll: true });
}
// Hiring or letting someone go rebuilds the floor and the chat; keep what's typed.
function keepTyped() {
  const w = ui.open && worker(ui.open);
  const ta = $("#chat textarea");
  if (w && ta) w.draft = ta.value || null;
}

function renderList() {
  const rows = game.workers.map((w) => {
    const [st, cls] = cardState(w);
    const last = (w.log ?? []).filter((l) => l.who !== "sys").at(-1);
    const prev = last ? (last.who === "you" ? `You: ${last.text}` : last.text) : w.hire.blurb;
    const unread = ui.open !== w.id && (w.log ?? []).slice(w.seen ?? 0).some((l) => l.who === "them");
    return { w, st, cls, prev, bad: last?.kind === "problem", unread };
  });
  const sig = JSON.stringify([ui.open, started, canHire(), quarter && !started && quarter.money - payroll(), openCandidates().map((c) => c.id), rows.map((r) => [r.w.id, r.st, r.prev, r.unread, atDesk(r.w)])]);
  if (sig === lastList) return;
  lastList = sig;
  const list = $("#crew");
  // The crew first (only once there is one), then whoever you can still hire, each with a Hire
  // button on their row. Hiring moves them up and opens their chat. The hire part goes once the
  // shift starts.
  const cands = canHire() ? openCandidates() : [];
  list.innerHTML = (rows.length ? `<div class="ct-list-head"><span class="ct-label">Crew</span><span class="ct-wage">${usd(payroll())} a shift</span></div>` : "")
    + rows.map((r) => `<button type="button" class="ct-convo ${ui.open === r.w.id ? "is-open" : ""} ${atDesk(r.w) ? "is-waiting" : ""}" data-open="${r.w.id}">
        ${r.unread ? `<span class="ct-unread" aria-label="unread"></span>` : ""}
        ${faceHTML(r.w.hire)}<b>${r.w.hire.name}</b>
        <span class="ct-chip ${r.cls}">${r.cls === "is-ok" ? CHECK : r.cls === "is-bad" ? ALERT : ""}${r.cls === "is-busy" ? busyHTML(r.st) : r.st}</span>
        <span class="ct-convo-prev ${r.bad ? "is-bad" : ""}">${escapeHTML(r.prev)}</span>
      </button>`).join("")
    + (cands.length ? `<div class="ct-list-head ${rows.length ? "is-sep" : ""}"><span class="ct-label">${words().hire}</span>${rows.length ? "" : `<span class="ct-wage">before the shift starts</span>`}</div>`
      + cands.map((c) => {
        // In a quarter you can't hire past what the budget covers for this shift.
        const broke = cantAfford(c);
        const tip = broke ? `With ${c.name} the crew would cost ${usd(payroll() + c.wage)} for the shift, and you have ${money(quarter.money)}.` : "";
        return robotCard(c, { cls: "ct-cand", action: `<button class="ct-btn is-gold ct-small-btn" type="button" data-hire="${c.id}" ${broke ? "disabled" : ""} ${tip ? `data-tooltip="${tip}"` : ""}>${words().hire}</button>${broke ? shortNoteFor(payroll() + c.wage, quarter.money) : ""}` });
      }).join("") : "");
  list.hidden = !list.innerHTML;
  list.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => openChat(b.dataset.open)));
  list.querySelectorAll("[data-hire]").forEach((b) => b.addEventListener("click", () => hire(b.dataset.hire)));
}

// The open panel: one worker's conversation.
function buildChat() {
  const box = $("#chat");
  const w = ui.open ? worker(ui.open) : null;
  const back = `<button class="ct-back" type="button" data-back>${BACK}Crew</button>`;
  if (w) {
    const h = w.hire;
    box.innerHTML = `
      <div class="ct-chat-head">
        ${back}${faceHTML(h)}
        <div class="ct-chat-who"><b>${h.name}</b><span class="ct-wage">${usd(h.wage)}/shift</span></div>
        <span class="ct-pips"></span>
        ${started ? "" : `<button class="ct-btn is-quiet ct-small-btn ct-off-btn" type="button" data-fire>${words().fire}</button>`}
      </div>
      <p class="ct-blurb">${h.blurb}</p>
      ${skillBadges(h)}
      <div class="ct-now" hidden></div>
      <details class="ct-pin" hidden><summary>${CHEVRON}<span class="ct-label">Instructions</span><span class="ct-pin-peek"></span></summary><div class="ct-pin-text"></div></details>
      <div class="ct-log"></div>
      <form class="ct-compose">
        <textarea class="ct-textarea" rows="2"></textarea>
        <button class="ct-btn is-gold" type="submit">Send</button>
      </form>`;
    const ta = $("textarea", box);
    ta.value = w.draft ?? "";
    $("[data-fire]", box)?.addEventListener("click", () => fire(w.id));
    // One conversation. Before a worker has working instructions, what you say becomes them; after
    // that, they decide whether a message changes their instructions, is a one-off, or is just talk.
    const send = () => {
      const text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      ta.value = "";
      w.draft = null;
      if (!w.ast || w.compileError) giveInstructions(w, text);
      else message(w, "message", text);
    };
    $(".ct-compose", box).addEventListener("submit", (e) => { e.preventDefault(); send(); });
    // Enter sends; Shift+Enter is a new line.
    ta.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.shiftKey) return;
      e.preventDefault();
      send();
    });
    const log = $(".ct-log", box);
    log._stick = true;
    log.addEventListener("scroll", () => { log._stick = log.scrollHeight - log.scrollTop - log.clientHeight < 24; });
    new ResizeObserver(() => { if (log._stick) log.scrollTop = log.scrollHeight; }).observe(log);
    w._cardSig = null;
    w._logSig = null;
  } else {
    box.innerHTML = "";
  }
  box.hidden = !box.innerHTML;
  $("[data-back]", box)?.addEventListener("click", () => { keepTyped(); $(".ct-side").classList.remove("is-chat"); });
}

// Clicking a robot: highlight it, and open its conversation.
function highlight(w) {
  for (const [id, b] of Object.entries(ui.bots)) b.classList.toggle("is-selected", id === w.id);
  scene.factory.sel = w.id;
}
function focusCard(w) {
  openChat(w.id);
  $(".ct-side").scrollIntoView({ block: "nearest", behavior: "smooth" });
}

// The conversation: what you said, what they said back, and what happened.
//   who: "you" | "them" | "sys"; kind: "yell" | "problem" | "desk" | "divider"
//   effect (a reply to you): what it did to their instructions, shown as one marker (EFFECTS)
function logLine(w, who, text, kind = "", effect) {
  // A divider with nothing said after it is replaced, so empty shifts don't stack up dividers.
  if (kind === "divider" && w.log?.at(-1)?.kind === "divider") w.log.pop();
  (w.log ??= []).push({ who, text, kind, effect });
  logEvent(clockT(), "chat", { worker: w.id, who, text, kind: kind || undefined, effect: effect?.type });
  if (w.log.length > 150) { w.log.shift(); w.seen = Math.max(0, (w.seen ?? 0) - 1); }
}
function renderLog(w, box) {
  const busy = w.compiling || ui.thinking[w.id];
  const sig = `${w.log?.length ?? 0}|${busy}`;
  if (sig === w._logSig) return;
  w._logSig = sig;
  const el = $(".ct-log", box);
  const lines = (w.log ?? []).map((l) => {
    if (l.kind === "divider") return `<div class="ct-divider"><span>${escapeHTML(l.text)}</span></div>`;
    if (l.who === "sys") return `<div class="ct-msg is-sys">${escapeHTML(l.text)}</div>`;
    if (l.who === "you") {
      const tag = l.kind === "yell" ? "To everyone" : "";
      return `<div class="ct-msg is-you">${tag ? `<span class="ct-label">${tag}</span>` : ""}${escapeHTML(l.text)}</div>`;
    }
    const tag = l.kind === "desk" ? `<span class="ct-label">At your desk</span>` : "";
    return `<div class="ct-msg is-them ${l.kind === "problem" ? "is-bad" : ""} ${l.kind === "desk" ? "is-desk" : ""}">${tag}${escapeHTML(l.text)}${effectHTML(l.effect)}</div>`;
  });
  if (busy) lines.push(`<div class="ct-msg is-sys is-busyline">${busyHTML(`${w.hire.name} is ${busyWord(w)}`)}</div>`);
  el.innerHTML = lines.join("");
  el.hidden = !lines.length;
  // Every new message scrolls to the bottom, and so does anything that changes the log's size while
  // you're reading the latest (the instructions row appearing above it, the window resizing).
  el._stick = true;
  el.scrollTop = el.scrollHeight;
}

// The chip on a worker's row: where they stand right now.
function cardState(w) {
  if (phase === "end") return ["Shift over", "is-off"];
  if (w.compiling) return ["Reading", "is-busy"];
  if (ui.thinking[w.id]) return ["Thinking", "is-busy"];
  if (atDesk(w)) return ["At your desk", "is-desk"];
  if (w.misfit) return ["Needs new instructions", "is-bad"];
  if (w.compileError) return ["Can't do this", "is-bad"];
  if (!w.ast) return ["Needs instructions", started ? "is-need" : "is-bad"];
  if (!started) return ["Ready", "is-ok"];
  // A jammed line says so, and a worker holding on says what for, instead of "Working" (Pam, from
  // Darby's playtest, 2026-12-04). The words match the floor's waiting tag.
  if (servicing(w)) return ["Waiting for service", "is-need"];
  if (game.stalled) return ["Line stopped", "is-bad"];
  if (actProgress(game, w)?.waiting) return [`Waiting for ${waitingFor(w)}`, "is-need"];
  if (w.now) return ["Doing a one-off", "is-ok"];
  if (w.gen && !w.programEnded) return ["Working", "is-ok"];
  return ["Out of things to do", "is-need"];
}
const CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ALERT = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M12 7.5v5.5M12 16.5h.01" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`;
// Reading or thinking looks the same everywhere (crew chip, status bar, chat, floor): the word,
// pulsing. Never dots or a speech bubble, which read as someone talking.
const busyWord = (w) => (w.compiling ? "reading" : "thinking");
const busyHTML = (text) => `<span class="ct-busy">${escapeHTML(text)}</span>`;
// What a reply did to the robot's instructions: every reply to you ends in exactly one of these.
const EFFECTS = {
  new: { label: () => "New instructions", icon: "check" },
  change: { label: () => "Changed instructions", icon: "check" },
  once: { label: (e) => `One-off: ${e.summary}`, icon: "once" },
  none: { label: () => "No change to instructions", icon: "none" },
};
const EFFECT_ICONS = {
  check: CHECK,
  once: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  none: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`,
};
function effectHTML(e) {
  if (!e) return "";
  const k = EFFECTS[e.type];
  return `<span class="ct-effect is-${e.type}">${EFFECT_ICONS[k.icon]}${escapeHTML(k.label(e))}</span>`;
}
function renderChat() {
  const w = ui.open ? worker(ui.open) : null;
  const box = $("#chat");
  if (!w || box.hidden) return;
  w.seen = w.log?.length ?? 0;
  renderLog(w, box);
  const b = budgetOf(w);
  const sig = `${b.n}/${b.max}|${w.now?.summary}|${w.orders}|${!!w.ast}|${w.compileError}|${atDesk(w)}`;
  if (sig === w._cardSig) return;
  w._cardSig = sig;
  const pips = $(".ct-pips", box);
  pips.innerHTML = `<span>thoughts</span>` + Array.from({ length: b.max }, (_, i) => `<i class="${i < b.n ? "is-on" : ""}"></i>`).join("");
  pips.dataset.tooltip = `Thoughts: ${b.n} of ${b.max}. ${w.hire.name} spends one to think through something unexpected; it refills by one every ${b.every}s while the shift runs. Talking to them is free.`;
  // Their working instructions, as they wrote them down, collapsed to one line. Hidden until they
  // have some.
  $(".ct-pin", box).hidden = !w.ast || !w.orders;
  $(".ct-pin-text", box).textContent = w.orders ?? "";
  $(".ct-pin-peek", box).textContent = w.orders ?? "";
  const now = $(".ct-now", box);
  now.hidden = !w.now;
  if (w.now) now.innerHTML = `<span class="ct-label">Doing now, then back to the instructions</span> ${escapeHTML(w.now.summary)}`;
  $("textarea", box).placeholder = atDesk(w) ? `Answer ${w.hire.name}…`
    : !w.ast || w.compileError ? `Tell ${w.hire.name} what to do, in your own words.` : `Talk to ${w.hire.name}…`;
}
// A worker changed their own instructions: their row flashes.
function flashRow(w) {
  const row = $(`#crew [data-open="${w.id}"]`);
  row?.classList.remove("is-changed"); void row?.offsetWidth; row?.classList.add("is-changed");
}

function budgetOf(w) {
  if (!w.budget) w.budget = { n: BUDGET.max, max: BUDGET.max, every: BUDGET.every, next: null };
  return w.budget;
}
function refill(w) {
  const b = budgetOf(w);
  if (b.n >= b.max) { b.next = null; return; }
  b.next ??= game.t + b.every;
  if (game.t >= b.next) { b.n++; b.next = b.n < b.max ? game.t + b.every : null; }
}

const worker = (id) => (id === "you" ? game.player : game.workers.find((w) => w.id === id));
const escapeHTML = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// ---------- talking to the model ----------

// A worker thinking shows "…" in a bubble, plus "?" when something unexpected set it off or "!"
// when you did (a message or a yell).
function setThinking(w, delta, mark) {
  ui.thinking[w.id] = Math.max(0, (ui.thinking[w.id] || 0) + delta);
  const on = ui.thinking[w.id] > 0;
  const bot = ui.bots[w.id];
  bot?.classList.toggle("is-thinking", on);
  if (on && mark) {
    bot?.querySelector(".ct-mark")?.remove();
    const m = document.createElement("div");
    m.className = `ct-mark${mark === "?" ? " is-q" : ""}`;
    m.textContent = mark;
    bot?.append(m);
  }
  if (!on) bot?.querySelector(".ct-mark")?.remove();
  showBusy(w);
}
/** Over a robot on the floor while it reads or thinks: the word, pulsing, no speech bubble. */
function showBusy(w) {
  const bot = ui.bots[w.id];
  if (!bot) return;
  const on = !!(w.compiling || ui.thinking[w.id]);
  let tag = bot.querySelector(".ct-bot-busy");
  if (!on) { tag?.remove(); return; }
  if (!tag) { tag = document.createElement("div"); tag.className = "ct-bot-busy ct-busy"; underBot(w.id).append(tag); }
  tag.textContent = busyWord(w);
}

const alive = (g, w) => g === game && g.workers.includes(w);

/**
 * A new quarter: does each carried-over worker's routine still move one of its contracts forward?
 * One that doesn't needs new instructions (red chip, Start waits) and says what doesn't fit, in
 * their own words (Pam, from Darby's playtest, 2026-12-04).
 */
function checkFit(crew) {
  const g = game;
  for (const w of crew) {
    if (!w.ast || w.compileError) continue;
    const fit = fitsContracts(g.level, w.hire, g.workers.map((x) => x.hire), w.ast, w.scope || w.orders);
    if (fit.ok) continue;
    w.misfit = true;
    w.compileError = fit.why;
    w.gen = null; w.ast = null;
    sayMisfit(g, w);
  }
}
function sayMisfit(g, w) {
  w.compiling = (w.compiling || 0) + 1; // they're reading the new contracts
  showBusy(w);
  misfit(g, w, w.compileError).then((said) => {
    if (!alive(g, w)) return;
    w.compiling--;
    showBusy(w);
    if (w.misfit) logLine(w, "them", said, "problem");
  });
}

/**
 * Robots coming onto a floor with instructions they already had. If a machine those need was placed
 * or put in storage since they read them (or they never finished reading), they read them again.
 * In a new quarter, everyone's routine is checked against its contracts.
 */
function checkCrew(crew, { newQuarter }) {
  const fit = [];
  for (const w of crew) {
    const unread = w.unread;
    w.unread = false;
    if (unread && w.misfit) sayMisfit(game, w);
    else if (unread ? w.orders : floorMoved(w, level)) rereadInstructions(w, { fit: newQuarter || w.misfit });
    else fit.push(w);
  }
  if (newQuarter) checkFit(fit);
}
/** The same instructions, read again on the floor as it is now. */
async function rereadInstructions(w, { fit }) {
  const g = game;
  logLine(w, "sys", "The floor changed, so they're reading their instructions again.");
  await giveInstructions(w, (w.ast && w.scope) || w.orders, { again: true });
  if (fit && alive(g, w)) checkFit([w]);
}

/** New instructions: the worker writes a program for them. Mid-shift, they switch over to it. */
async function giveInstructions(w, text, { again = false } = {}) {
  const g = game;
  // Record the instructions now, before the model answers, so coworkers who get theirs at the same
  // time see them. (Without this Pip, told to pack and ship, saw nobody hauling and fetched widgets
  // too.)
  w.orders = text;
  w.draft = null;
  w.compileError = null;
  w.misfit = false;
  w.compiling = (w.compiling || 0) + 1;
  if (!again) logLine(w, "you", text);
  if (again) { w.gen = null; w.ast = null; } // the floor changed: the old routine is out until they've read it
  w.floor = [...g.level.stations];
  clearBubble(w);
  showBusy(w);
  let r;
  try {
    r = await compile(g, w, text);
  } catch (e) {
    r = { error: e };
  }
  if (!alive(g, w)) return;
  w.compiling--;
  showBusy(w);
  if (w.orders !== text) return; // newer instructions came in meanwhile
  w.now = null;
  if (r.error) {
    // The model itself couldn't be reached: that's not the worker's fault, so say what happened.
    bubble(w, "(static)");
    w.compileError = "couldn't reach the model";
    w.gen = null; w.ast = null;
    logLine(w, "sys", `Couldn't reach the model (${r.error.message}). Give the instructions again.`);
  } else if (r.problem) {
    w.compileError = r.problem;
    w.gen = null; w.ast = null;
    logLine(w, "them", r.problem, "problem");
  } else {
    logLine(w, "them", r.reply, "", { type: "new" });
    w.orders = r.instructions;
    w.scope = text; // your own words: what thinking is checked against (brains.js)
    logEvent(clockT(), "instructions", { worker: w.id, text: r.instructions });
    setProgram(g, w, r.ast);
    w.lastThought = null;
  }
}

/** You said something to a worker ("message"), or yelled to the floor ("yell"). Always answered. */
function message(w, kind, text) {
  const b = scene.factory.bots.get(w.id);
  if (b) b.jump = 1; // they hear you
  if (kind === "message") logLine(w, "you", text);
  else logLine(w, "you", text, "yell");
  // You answered: someone waiting at your desk stays for the rest of the conversation.
  if (w.waiting) w.waiting.until = Infinity;
  return wake(w, { kind, text }, "!");
}

/** Something unexpected happened, or their program called think(): spend a thought on it. */
function think(w, trigger, problem) {
  budgetOf(w).n--;
  w.lastThought = { problem, t: game.t };
  return wake(w, trigger, "?");
}

/** Call the model and act on the answer. Resolves true if they answered. */
async function wake(w, trigger, mark) {
  const g = game;
  setThinking(w, +1, mark);
  let r;
  try {
    r = await respond(g, w, trigger);
  } catch (e) {
    if (!alive(g, w)) return false;
    setThinking(w, -1);
    if (w.waiting) w.waiting.until = g.t + RULES.deskWait;
    bubble(w, "(static)");
    logLine(w, "sys", `Couldn't reach the model (${e.message}).`);
    return false;
  }
  if (!alive(g, w)) return false;
  setThinking(w, -1);
  if (r.kind === "boss") {
    if (!atDesk(w)) goToDesk(g, w, trigger.text);
    deskMessage(w, r.reply);
    return true;
  }
  logLine(w, "them", r.reply, "", r.kind === "once" ? { type: "once", summary: r.summary } : { type: r.kind === "change" ? "change" : "none" });
  bubble(w, r.reply);
  if (r.kind === "once") {
    w.now = { summary: r.summary };
    setNow(g, w, r.nowAst);
  } else if (r.kind === "change") {
    w.orders = r.instructions;
    w.scope = r.scope;
    logEvent(clockT(), "instructions", { worker: w.id, text: r.instructions, changed: true });
    w.draft = null;
    w.compileError = null;
    w.now = null;
    setProgram(g, w, r.ast);
    flashRow(w);
  }
  clearDesk(w);
  resume(g, w);
  return true;
}

// What a worker says at your desk when they came over without thinking it through first (they're
// out of thinking budget, or the same problem came back).
function deskLine(ev) {
  if (ev.reason === "ended") return "I've done everything you told me, but the order isn't done yet. What should I do next?";
  if (ev.reason === "stuck") return `I keep running into trouble: ${ev.detail}. What should I do?`;
  if (ev.reason === "stalled") return "Nothing's moving on the floor and I don't know why. What should I do?";
  if (ev.reason === "full" || ev.reason === "worn") return `${ev.detail}. What should I do?`;
  return "I got tangled up in my instructions. Can you tell me again, another way?";
}

function onUnexpected(w, ev) {
  if (atDesk(w) || ui.thinking[w.id] || w.compiling) return; // already on it
  const problem = `${ev.reason}: ${ev.detail}`;
  const repeat = w.lastThought?.problem === problem && game.t - w.lastThought.t < REPEAT_WINDOW;
  if (!repeat && budgetOf(w).n > 0) {
    const text = ev.reason === "ended" ? `${ev.detail}.` : ev.reason === "stuck" ? `you keep failing: ${ev.detail}.`
      : ev.reason === "stalled" ? `${ev.detail}, and the order isn't done. Is something you're doing (or waiting for) holding up the line?`
      : ev.reason === "worn" ? `${ev.detail}. Nobody has come.`
      : ev.reason === "full" ? `${ev.detail}. Nobody has made room. Is your routine waiting on something only you could do (like packing what's there first)?`
      : `your program broke down (${ev.detail}), so you've stopped working.`;
    think(w, { kind: "unexpected", text }, problem);
    return;
  }
  // Out of thoughts, or thinking didn't fix it: come and ask.
  goToDesk(game, w, ev.detail);
  const line = deskLine(ev);
  deskMessage(w, line);
}

$("#yellForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("#yellInput");
  const text = input.value.trim();
  if (!text || !game || !game.workers.length) return;
  input.value = "";
  for (const w of game.workers) message(w, "yell", text);
});

// ---------- speech bubbles, the desk, feed, floaters ----------

function bubble(w, text, { thinking = false, problem = false, hold = false } = {}) {
  const bot = ui.bots[w.id];
  if (!bot) return;
  clearBubble(w);
  const b = document.createElement("div");
  b.className = "ct-bubble" + (thinking ? " is-thinking" : "") + (problem ? " is-problem" : "");
  const r = scene.person(w.id), right = $(".ct-side").getBoundingClientRect().left || innerWidth;
  if (r && r.x > right - 190) b.classList.add("is-right"); else if (r && r.x < 150) b.classList.add("is-left");
  // Bubbles stay short so neighbors don't cover each other; the floor radio has the whole line.
  b.textContent = text.length > 90 ? `${text.slice(0, 87).replace(/\s+\S*$/, "")}…` : text;
  bot.append(b);
  if (!hold) ui.bubbleTimers[w.id] = setTimeout(() => b.remove(), Math.min(7000, 2500 + text.length * 45));
}
function clearBubble(w) {
  clearTimeout(ui.bubbleTimers[w.id]);
  ui.bots[w.id]?.querySelectorAll(".ct-bubble").forEach((b) => b.remove());
}

/** A worker at your desk: their question goes in their card, and the card lights up. */
function deskMessage(w, text) {
  logLine(w, "them", text, "desk");
  w._cardSig = null;
  bubble(w, ownerName(level) ? `${ownerName(level)}?` : "Got a minute?", { problem: true, hold: true });
}
function clearDesk(w) {
  if (w._cardSig !== undefined) w._cardSig = null;
}

function oops(w, text) {
  const bot = ui.bots[w.id];
  if (!bot) return;
  bot.querySelector(".ct-oops")?.remove();
  clearTimeout(ui.oopsTimers[w.id]);
  const el = document.createElement("div");
  el.className = "ct-oops";
  el.textContent = text;
  underBot(w.id).append(el);
  ui.oopsTimers[w.id] = setTimeout(() => el.remove(), 2200);
}
/** A word that floats up from a spot on the screen (px). */
function floater(text, at, bad) {
  const el = document.createElement("div");
  el.className = "ct-float" + (bad ? " is-scrap" : "");
  el.textContent = text;
  el.style.left = `${at.x}px`; el.style.top = `${at.y}px`;
  floor.append(el);
  setTimeout(() => el.remove(), 1700);
}

const lastSaid = {};

// ---------- sound (decision 97) ----------
// The files are made by tools/sounds.mjs; src/sound.js says which event makes which sound. On by
// default; the speaker button turns it off and the choice is remembered.
const SOUND_KEY = "clanker-tycoon:sound";
const sfx = createSoundPlayer(SOUNDS, (name) => new URL(`../sounds/${name}.mp3`, import.meta.url).href);
let soundOn = (() => { try { return localStorage.getItem(SOUND_KEY) !== "off"; } catch { return true; } })();
const feet = new Map();
/** Sounds made this frame, for the tests: [{ sound, x }]. */
const heard = [];
function hear(cues) {
  for (const c of cues) {
    heard.push(c); if (heard.length > 200) heard.shift();
    if (soundOn) sfx.play(c.sound, c.x);
  }
}
function setSound(on) {
  soundOn = on;
  try { localStorage.setItem(SOUND_KEY, on ? "on" : "off"); } catch {}
  logEvent(game?.t ?? null, "sound", { on });
  showSound();
  if (on) sfx.loadAll();
}
function showSound() {
  const on = soundOn, b = $("#soundBtn");
  b.classList.toggle("is-off", !on);
  b.setAttribute("aria-label", on ? "Sound on" : "Sound off");
  b.dataset.tooltip = on ? "Sound is on. Click to turn it off." : "Sound is off. Click to turn it on.";
}
showSound();
$("#soundBtn").addEventListener("click", () => setSound(!soundOn));
// Browsers only let a page make sound after a click or a key, so the sounds load on the first one.
for (const kind of ["pointerdown", "keydown"]) document.addEventListener(kind, () => { if (soundOn) sfx.loadAll(); }, { once: true, capture: true });

function handleEvents() {
  hear(eventCues(game, game.events));
  for (const ev of game.events.splice(0)) {
    scene.factory.event(ev);
    if (ev.type !== "say") { const { type, t, ...rest } = ev; logEvent(t, "sim", { event: type, ...rest }); }
    const w = ev.worker && worker(ev.worker);
    switch (ev.type) {
      case "say":
        bubble(w, ev.text);
        if (lastSaid[w.id] !== ev.text) logLine(w, "them", ev.text);
        lastSaid[w.id] = ev.text;
        break;
      case "fail": if (w) oops(w, w.isPlayer ? ev.why.replace(/^I'm /, "you're ").replace(/\bmy\b/g, "your") : `can't: ${ev.why}`); break;
      case "unexpected": if (w && !w.isPlayer) onUnexpected(w, ev); break;
      case "thinkRequest":
        // think() in a program only goes ahead with budget left; otherwise they carry on.
        if (w && !ui.thinking[w.id] && budgetOf(w).n > 0) think(w, { kind: "think", text: ev.reason || "(no reason given)" }, `think: ${ev.reason}`);
        break;
      case "nowDone":
        if (w?.now) logLine(w, "sys", `Finished the one-off (${w.now.summary}), back to the instructions.`);
        if (w) w.now = null;
        break;
      case "worn":
        { const at = STATIONS[ev.station ?? "PAINT"]; floater("Worn out", scene.at(at.x, at.y, 2.2), true); }
        break;
      case "ship": {
        floater(ev.matched ? "Shipped" : "Not ordered", scene.at(107, STATIONS.DOCK.y, 2.1), !ev.matched); // over the truck
        break;
      }
      case "gaveUp": clearBubble(w); clearDesk(w); logLine(w, "sys", "Gave up waiting at your desk and went back to work."); break;
      case "end": endLevel(); break;
    }
  }
}

// ---------- the loop ----------

// Game time for the play log: null until the clock starts.
const clockT = () => (started ? game.t : null);
const crewSummary = () => game.workers.map((w) => ({ worker: w.id, instructions: w.ast ? w.orders : null, problem: w.compileError || undefined }));
// Every few seconds of play, where everyone is and what they're doing.
let lastSnap = -1e9;
function snapshot() {
  if (game.t - lastSnap < 5) return;
  lastSnap = game.t;
  const who = (w) => ({ id: w.id, x: Math.round(w.x), y: Math.round(w.y), at: w.station, holding: w.holding ? (w.holding.kind === "box" ? `box:${w.holding.colors.join("")}` : w.holding.color) : null,
    doing: w.act ? (w.act.limit ? `waiting(${w.act.a?.action})` : w.act.kind ?? w.act.a?.action) : null, desk: atDesk(w) || undefined });
  logEvent(game.t, "snapshot", {
    you: who(game.player), workers: game.workers.map(who),
    stations: Object.fromEntries(Object.entries(game.stations).map(([k, items]) => [k, items.map((i) => (i.kind === "box" ? `box:${i.colors.join("")}` : i.color))])),
    wear: { ...game.wear }, order: game.order.map((l) => `${l.color} ${l.done}/${l.count}`).join(", "),
  });
}

const HOURGLASS = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h12M6 22h12M7 2v4l5 6-5 6v4M17 2v4l-5 6 5 6v4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
/** Stuck at a worn-out machine? Between two actions, the last answer stands, so the words don't blink. */
function servicing(w) {
  const now = started && !game.over ? needsService(game, w) : false;
  if (now !== null) w._service = now;
  return !!w._service;
}
/** What a worker holding on at a station is waiting for, as HTML for their tag. */
function waitingFor(w) {
  if (servicing(w)) return "service";
  const a = w.act?.a ?? {};
  const dot = (c) => `<span class="ct-dot c-${c}"></span>`;
  if (a.action === "putDown") return "room";
  if (a.action === "pack") return a.color ? `3 ${dot(a.color)}` : "3 widgets";
  if (a.action === "pickUp") {
    if (a.box || (!a.color && w.station === "PACK")) return "a box";
    return a.color ? dot(a.color) : "a widget";
  }
  return "something";
}

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function render() {
  placeFloor();
  for (const w of [game.player, ...game.workers]) {
    const bot = ui.bots[w.id];
    if (!bot) continue;
    // Work that takes time fills a bar. Waiting on something at a station says so in words instead.
    const pr = actProgress(game, w);
    const working = pr && !pr.waiting;
    const bar = bot.querySelector(".ct-bot-bar");
    bar.classList.toggle("is-on", !!working);
    if (working) bar.firstElementChild.style.transform = `scaleX(${pr.p})`;
    const wait = pr?.waiting || servicing(w) ? waitingFor(w) : "";
    if (bot._wait !== wait) {
      bot._wait = wait;
      bot.querySelector(".ct-wait")?.remove();
      if (wait) underBot(w.id).insertAdjacentHTML("beforeend", `<div class="ct-wait">${HOURGLASS}<span>waiting for</span>${wait}</div>`);
    }
    if (w.isPlayer) continue;
    if (!atDesk(w) && w._wasAtDesk) clearBubble(w);
    w._wasAtDesk = atDesk(w);
    if (started && !game.over) refill(w);
  }
  if (game.version !== lastVersion) {
    lastVersion = game.version;
    for (const [key, el] of Object.entries(ui.stations)) {
      if (!editing) el.querySelector(".ct-st-items").innerHTML = picksHTML(game.stations[key]);
      if (wears(key)) {
        const worn = game.wear[key] >= 100;
        el.classList.toggle("is-worn", worn);
        el.querySelector(".ct-worn")?.remove();
        if (worn) el.insertAdjacentHTML("beforeend", `<span class="ct-worn">Worn out</span>`);
      }
    }
  }
  for (const [key, el] of Object.entries(ui.stations)) el.classList.toggle("is-here", game.player.station === key && !game.player.act);
  // In a quarter: the money left (the crew's pay comes out at Start). Otherwise what the crew costs.
  // At the end of a business quarter it's the budget after the clients pay, the same as the card.
  const labor = quarter ? money(quarter.money + (quarter.payout ?? 0)) : `${usd(started ? game.laborCost : payroll())}`;
  if ($("#labor").textContent !== labor) $("#labor").textContent = labor;
  // With a shift length the clock counts down what's left of it.
  const left = level.shift ? Math.max(0, level.shift - game.t) : null;
  const clock = left == null ? fmtTime(game.t) : `${fmtTime(Math.ceil(left))} left`;
  if (clock !== lastClock) {
    lastClock = clock;
    $("#clock").innerHTML = clock.replace(" left", "<small> left</small>");
    $("#clock").classList.toggle("is-low", left != null && left <= 10);
  }
  renderReady();
  const order = game.order.map((l) => `${l.color}${l.done}`).join();
  if (order !== lastOrder) {
    lastOrder = order;
    $("#orders").innerHTML = game.order.map((l, i) => {
      // A contract's ticket also says what it pays; once it's all shipped, that money is coming.
      const c = level.contracts?.[i], full = l.done >= l.count;
      return c ? ticketHTML(l.color, `${l.done}/${l.count}`, { cls: full ? "is-shipped" : "", tip: `${c.count} ${c.color} boxes. Pays ${usd(c.pay)} at the end of the quarter if they've all shipped.`, pay: c.pay, paid: full })
        : ticketHTML(l.color, `${l.done}/${l.count}`, { cls: full ? "is-done" : "", tip: orderLineText(level, l), loose: level.ship !== "boxes" });
    }).join("");
  }
  renderHands();
  renderList();
  renderChat();
  renderCoach();
}

// One line on the floor telling you what to do next.
function renderCoach() {
  let text = "";
  const deskVisitor = game.workers.find((w) => atDesk(w));
  const idle = game.workers.find((w) => !w.ast && !w.compiling && !w.compileError);
  const cantDo = game.workers.find((w) => w.compileError);
  const worn = level.worn && game.wear.PAINT >= 100;
  // A quarter's later shifts say where you stand instead of the level's opening line.
  const start = quarter && quarter.shift > 1
    ? `Shift ${quarter.shift} of ${level.quarter.shifts}. What's shipped counts toward the ${level.contracts ? "contracts" : "quota"}, and your crew is still here. Change who's on the shift or their instructions, then press <b>Start</b>.`
    : level.start;
  // Before the shift, who still needs instructions is said by their crew chip and by Start's status
  // bar, not again here (decision 71).
  if (phase === "plan") text = cantDo?.misfit ? `${cantDo.hire.name}'s instructions don't fit this quarter's contracts; their chat says why. Give them new ones, or ${WORDS.takeOff(cantDo.hire.name)}.`
    : cantDo ? `${cantDo.hire.name} can't do their instructions; their chat says why. Change them, or ${WORDS.takeOff(cantDo.hire.name)}.`
    : start + (level.pool.length ? "" : " Press <b>Start</b> when you're ready.");
  else if (worn) text = level.worn;
  else if (deskVisitor) text = `${deskVisitor.hire.name} came to your desk. Answer in their chat.`;
  else if (idle) text = `${idle.hire.name} is waiting for instructions. Tell them what to do in their chat.`;
  else if (cantDo) text = `${cantDo.hire.name} can't do their instructions; their chat says why.`;
  const el = $("#coach");
  if (el._text !== text) { el.innerHTML = text; el._text = text; }
  el.hidden = !text;
}

function frame(now) {
  const real = Math.max(0, now - lastFrame) / 1000, dt = Math.min(0.1, real); // the sim never leaps after a stall
  lastFrame = now;
  if (game && phase === "run" && started && !paused && !game.over) { step(game, dt); hear(footstepCues(game, feet)); handleEvents(); snapshot(); }
  else feet.clear(); // paused or between shifts: nobody's mid-stride
  const behindMenu = scene.factory.s === demo && demo;
  if (behindMenu) { step(demo, dt); for (const ev of demo.events.splice(0)) scene.factory.event(ev); }
  scene.frame(dt, !!behindMenu || (phase === "run" && started && !paused && !game?.over), real);
  if (game && phase !== "menu") render();
  requestAnimationFrame(frame);
}

// ---------- screens ----------

/**
 * Open a level at the start of its shift. With `again`, the same crew comes back with the same
 * instructions (and the routines they already worked out), ready to edit before you press Start.
 * In a quarter, `shift` says which shift that is: "restart" plays this one again (undoing what it
 * spent and shipped, if it ran), "next" moves on to the next one, and "new" starts the quarter over.
 */
function openLevel(L, { again = false, shift = "restart", keepCrew = false, relaid = false, resume = null } = {}) {
  // A new quarter of contracts keeps the crew from the last one, with their instructions; so does
  // the same shift on a floor you just rearranged (`relaid`). A run picked up from a save brings its
  // crew from the save.
  const crew = restoredCrew && L.contracts ? restoredCrew : (again && game?.level === L) || (keepCrew && game?.level.contracts && game.bizId === biz?.id) || relaid ? game.workers : [];
  restoredCrew = null;
  endState = null;
  const ran = started || phase === "end";
  if (resume) quarter = { ...resume, done: [...resume.done], start: { money: resume.money, done: [...resume.done] } };
  else if (!L.quarter) quarter = null;
  else if (!again || shift === "new") quarter = newQuarter(L);
  else if (shift === "next") nextShift(quarter);
  else if (ran) restartShift(quarter);
  if (quarter) quarter.payout = 0; // set only on the quarter card, until you leave it
  level = L;
  game = newGame(L, [], undefined, { done: quarter?.done });
  // Whose floor this is: a new quarter keeps the crew only from the same run, never from a run you
  // left for the menu (a new run used to start with the last run's robots on the floor).
  game.bizId = L.contracts ? biz?.id : null;
  for (const old of crew) {
    // Skills trained between quarters come with them.
    const w = addWorker(game, L.roster?.[old.id] ?? old.hire);
    restoreRobot(w, old);
    // The conversation carries on from shift to shift, with a divider where the new one starts.
    // A new quarter says so, never "Shift 1, again" (Darby's playtest, 2026-12-04).
    if (keepCrew) logLine(w, "sys", "New quarter", "divider");
    else if (ran) logLine(w, "sys", quarter && shift !== "new" ? `Shift ${quarter.shift}${shift === "restart" ? ", again" : ""}` : "New shift", "divider");
  }
  if (L.contracts) checkCrew(game.workers, { newQuarter: keepCrew });
  startShift(L, { again, crew: crewSummary(), quarter: quarter ? { shift: quarter.shift, money: Math.floor(quarter.money), done: quarter.done } : undefined,
    contracts: L.contracts ? { picked: L.contracts.map(({ id, color, count, pay }) => ({ id, color, count, pay })), machines: biz?.machines.map((x) => x.key) ?? [], floor: biz?.floor.at } : undefined });
  started = false;
  lastVersion = -1; lastClock = null; lastOrder = ""; lastHands = ""; lastList = ""; lastReady = "";
  ui.thinking = {};
  keysDown.clear();
  ui.open = null;
  $(".ct-side").classList.remove("is-chat");
  scene.show(game, L, { name: L.contracts ? biz?.name : "Training", owner: L.owner });
  scene.factory.hidePeople = false;
  setNight(!!quarter && quarter.shift % 2 === 0);
  buildFloor();
  buildCrew();
  showShift();
  $("#levelName").hidden = !!tutorial && LESSONS.includes(L); // the lesson bar already names it
  $("#goalLabel").textContent = L.contracts ? "Contracts" : quarter ? "This quarter" : "Today's order";
  $("#laborLabel").textContent = quarter ? WORDS.funds.toLowerCase() : WORDS.labor;
  $(".ct-cash").classList.toggle("is-funds", !!quarter); // in a quarter, your funds are big (Mike)
  $("#startScreen").classList.add("is-hidden");
  $("#boardScreen").classList.add("is-hidden");
  $("#endScreen").classList.add("is-hidden");
  $("#pauseScreen").classList.add("is-hidden");
  paused = false;
  setPhase("plan");
  renderFloorEdit();
  showLesson(L);
  scene.aim("floor");
  if (L.contracts) saveNow();
}

function endLevel() {
  setPhase("end");
  if (quarter) return endQuarterShift();
  const t = game.t;
  const won = game.won;
  if (won && (!best[level.id] || t < best[level.id].time)) best[level.id] = { time: t };
  const total = game.order.reduce((a, l) => a + l.count, 0), done = game.order.reduce((a, l) => a + l.done, 0);
  logEvent(t, "end", { won, shipped: `${done}/${total}`, labor: Math.round(game.laborCost), crew: crewSummary() });
  $("#endTitle").textContent = won ? "Order filled" : "Shift over";
  $("#endNote").textContent = won ? "" : "The order didn't ship before the shift ended. Try again keeps your crew and their instructions.";
  setEndStats("", [[won ? "Finished in" : "Shipped", won ? fmtTime(t) : `${done}/${total}`], ...(game.workers.length ? [["Labor cost", `${usd(Math.round(game.laborCost))}`, LOSS], ["Crew", game.workers.length]] : [])]);
  // In the tutorial, a lesson done leads to the next one, and the last one finishes it.
  const lesson = tutorial ? LESSONS.indexOf(level) : -1;
  const next = won && (lesson >= 0 ? LESSONS[lesson + 1] : LEVELS.find((L) => L.id === level.id + 1));
  const finish = won && lesson >= 0 && !next;
  const btns = [];
  if (next) btns.push(`<button class="ct-btn is-gold" data-go="next">Next: ${next.name}</button>`);
  if (finish) btns.push(`<button class="ct-btn is-gold" data-go="finish">Finish Tutorial</button>`);
  btns.push(`<button class="ct-btn ${next || finish ? "is-quiet" : "is-gold"}" data-go="again">Try again</button>`);
  btns.push(`<button class="ct-btn is-quiet" data-go="menu">${WORDS.mainMenu}</button>`);
  $("#endBtns").innerHTML = btns.join("");
  $("#endBtns").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.go === "next") openLevel(next);
    else if (b.dataset.go === "finish") endTutorial("finish");
    else if (b.dataset.go === "again") openLevel(level, { again: true });
    else showMenu();
  }));
  $("#endScreen").classList.remove("is-hidden");
}

// A quarter's shift ended: the quota's met, there's another shift to go, or the quarter's over.
/** The numbers on a shift or quarter card, all in one row however many there are, under `top`. */
function setEndStats(top, stats) {
  const el = $("#endStats");
  el.classList.remove("is-shown");
  el.style.setProperty("--n", stats.length);
  el.innerHTML = top + stats.map(([l, v, cls = ""]) => `<div><div class="ct-label">${l}</div><div class="ct-stat-value ${cls}">${v}</div></div>`).join("");
}
/** Said when the quarter ends before its last shift: which shifts are skipped. */
function earlyLine(n, of) {
  if (n >= of) return "";
  const skipped = of - n === 1 ? `shift ${of} is` : of - n === 2 ? `shifts ${n + 1} and ${of} are` : `shifts ${n + 1} to ${of} are`;
  return `Everything shipped in shift ${n} of ${of}, so the quarter ends early and ${skipped} skipped.`;
}
function endQuarterShift() {
  const Q = level.quarter, n = quarter.shift;
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const shippedBefore = sum(quarter.done);
  closeShift(quarter, game);
  const total = sum(level.order.map((l) => l.count)), done = sum(quarter.done);
  const won = game.won, last = n >= Q.shifts;
  if (level.contracts) return endBusinessShift(won, last, done, total, shippedBefore);
  const left = money(quarter.money), spent = money(Q.budget - quarter.money);
  logEvent(game.t, "end", { won, quarter: { shift: n, of: Q.shifts }, shipped: `${done}/${total}`, labor: Math.round(game.laborCost), money: Math.floor(quarter.money), crew: crewSummary() });
  if (won && (!best[level.id] || quarter.money > best[level.id].left)) best[level.id] = { left: quarter.money };
  // The quarter ends as soon as the quota ships; what's left of the budget is saved.
  const stats = won ? [["Shifts", `${n} of ${Q.shifts}`], [`${WORDS.crewPay}, all shifts`, spent, LOSS], [WORDS.funds, left, GAIN]]
    : !last ? [[`Shipped ${WORDS.thisShift.toLowerCase()}`, `${done - shippedBefore}`], [`${WORDS.crewPay} ${WORDS.thisShift.toLowerCase()}`, `${usd(Math.round(game.laborCost))}`, LOSS], [WORDS.funds, left, GAIN]]
    : [["Shipped", `${done}/${total}`], [`${WORDS.crewPay}, all shifts`, spent, LOSS], [WORDS.funds, left, GAIN]];
  $("#endTitle").textContent = won ? "Quota met" : !last ? `Shift ${n} done` : "Quota missed";
  const shiftsLeft = Q.shifts - n;
  $("#endNote").textContent = won ? `${earlyLine(n, Q.shifts)} You saved ${left} of your ${usd(Q.budget)} in funds.`.trim()
    : !last ? `${countsLine(level.order.map((l) => l.count), quarter.done, shiftsLeft)} Your crew and their instructions stay; change who's on the shift before the next one if you like.`
    : "The quarter ended short of the quota.";
  // What's still to ship, as the same tickets the floor shows.
  const togo = won ? "" : `<div class="ct-end-togo"><span class="ct-label">Still to ship</span>${level.order.map((l, i) => {
    const n = l.count - quarter.done[i];
    return n > 0 ? ticketHTML(l.color, n) : "";
  }).join("")}</div>`;
  setEndStats(togo, stats);
  const btns = won || last
    ? [["new", "Try again", true], ...(won ? [] : [["restart", WORDS.replayShift]])]
    : [["next", "Next shift", true], ["restart", WORDS.replayShift]];
  $("#endBtns").innerHTML = btns.map(([go, text, gold]) => `<button class="ct-btn ${gold ? "is-gold" : "is-quiet"}" data-go="${go}">${text}</button>`).join("")
    + `<button class="ct-btn is-quiet" data-go="menu">${WORDS.mainMenu}</button>`;
  $("#endBtns").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.go === "menu") showMenu();
    else openLevel(level, { again: true, shift: b.dataset.go });
  }));
  $("#endScreen").classList.remove("is-hidden");
}

// ---------- the floor editor (decision 85) ----------
// Before a shift on your business's floor you can rearrange it: drag a machine to an open slot, or
// onto another one to swap the two; drag it to "In storage" to take it off the floor. Done lays the
// shift out again on the new floor with the same crew and instructions. Supply, the dock and your
// desk are bolted down.

const ICON_LOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;
const ICON_MOVE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M15 19l-3 3-3-3M19 9l3 3-3 3M2 12h20M5 9l-3 3 3 3M9 5l3-3 3 3"/></svg>`;
let editing = false, drag = null;
// Moving a station straight on the floor (Mike, 2026-12-04): before Start, a movable station shows
// it can move, and dragging it opens the floor editor for that one drag. `quick` is that drag;
// `press` is a pointer down on a station that hasn't moved far enough to count as a drag yet.
let quick = false, press = null, quietClicksUntil = 0;
const onBusinessFloor = () => !!(biz && level?.contracts && level.positions);
const nameOf = (key) => STATIONS[key].label;
const andList = (xs) => xs.join(", ").replace(/, ([^,]*)$/, " and $1");

/** The plan bar's Edit floor button: it pulses while something new waits in storage (Mike). */
function renderFloorEdit() {
  const show = onBusinessFloor() && phase === "plan";
  $("#floorEdit").hidden = !show;
  markMovable();
  if (!show) { $("#newNote").hidden = true; return; }
  const f = biz.floor, fresh = f.fresh ?? [];
  const reading = game.workers.find((w) => w.compiling);
  const btn = $("#editFloorBtn");
  btn.classList.toggle("is-new", fresh.length > 0);
  btn.disabled = !!reading;
  if (reading) btn.dataset.tooltip = `${reading.hire.name} is still reading their instructions.`; else delete btn.dataset.tooltip;
  $("#storageBadge").hidden = !f.storage.length;
  $("#storageBadge").textContent = f.storage.length;
  $("#newNote").hidden = !fresh.length;
  $("#newNote").innerHTML = fresh.length ? `New: <b>${andList(fresh.map(nameOf))}</b> <button class="ct-link" id="keepStored">Keep in storage</button>` : "";
  $("#newNote").dataset.tooltip = fresh.length ? `Bought and waiting in storage. Place ${fresh.length > 1 ? "them" : "it"} with Edit floor, or Start puts ${fresh.length > 1 ? "them" : "it"} in the nearest free slot.` : "";
  $("#keepStored")?.addEventListener("click", () => { keepInStorage(biz.floor); logEvent(null, "floor_keep", { storage: [...biz.floor.storage] }); renderFloorEdit(); });
}

/** Can stations be dragged on the floor right now? Before Start, on your own floor, nobody reading. */
const canMove = () => onBusinessFloor() && phase === "plan" && !started && !editing && !game?.workers.some((w) => w.compiling);

/**
 * Before Start, every movable station (not the Dock, not your desk) gets the editor's move handle,
 * and pointing at it outlines it and says "Drag to move". It's the control, so it shows every
 * quarter; only quarter 1 also gets the hint to swap Supply and Pack (Mike). Mid-shift none of it.
 */
function markMovable() {
  const on = canMove();
  document.body.classList.toggle("can-move", on);
  for (const [key, el] of Object.entries(ui.stations ?? {})) {
    const movable = on && biz.floor.at[key] != null;
    el.classList.toggle("is-quick", movable);
    el.querySelectorAll(".ct-quick-handle, .ct-move-tip").forEach((x) => x.remove());
    if (movable) {
      // The tip sits above the handle, so it's drawn here rather than as a tooltip, which would cover it.
      el.insertAdjacentHTML("beforeend", `<span class="ct-handle ct-quick-handle">${ICON_MOVE}</span><span class="ct-move-tip">Drag to move</span>`);
      delete el.dataset.tooltip;
    } else if (game) el.dataset.tooltip = stationTip(key);
  }
  swapHint(on);
}

/** Quarter 1 only: Supply starts by the Dock, so a dashed arrow says to swap it with Pack (Mike). */
function swapHint(on) {
  floor.querySelector(".ct-swap-hint")?.remove();
  const at = biz?.floor?.at;
  if (!on || biz.quarters !== 0 || at?.SUPPLY == null || at?.PACK == null) return;
  const S = SLOTS[at.SUPPLY], P = SLOTS[at.PACK];
  if (S.x <= P.x) return; // already swapped: Pack is the one nearer the Dock
  const hint = document.createElement("div");
  hint.className = "ct-swap-hint";
  hint._between = [S, P];
  hint.innerHTML = `<svg aria-hidden="true"><line/><path/></svg><span class="ct-swap-tag"><b>Swap Supply and Pack</b>Drag one onto the other.</span>`;
  floor.append(hint);
}
/** The hint's arrow runs along the floor from Supply to Pack, whatever the camera is doing. */
function placeSwapHint() {
  const hint = floor.querySelector(".ct-swap-hint");
  if (!hint) return;
  const [S, P] = hint._between, dx = P.x - S.x, dy = P.y - S.y, len = Math.hypot(dx, dy), out = Math.min(dx ? 9.5 / Math.abs(dx / len) : 1e9, dy ? 7 / Math.abs(dy / len) : 1e9) / len;
  const a = scene.at(S.x + dx * out, S.y + dy * out), b = scene.at(P.x - dx * out, P.y - dy * out);
  const sig = [a.x, a.y, b.x, b.y].map(Math.round).join();
  if (hint._sig === sig) return;
  hint._sig = sig;
  const L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
  const line = hint.querySelector("line"), tag = hint.querySelector(".ct-swap-tag");
  for (const [k, v] of Object.entries({ x1: a.x, y1: a.y, x2: b.x - ux * 14, y2: b.y - uy * 14 })) line.setAttribute(k, v);
  hint.querySelector("path").setAttribute("d", `M${b.x} ${b.y} l${-ux * 22 - uy * 13} ${-uy * 22 + ux * 13} l${uy * 26} ${-ux * 26} z`);
  tag.style.left = `${(a.x + b.x) / 2}px`; tag.style.top = `${(a.y + b.y) / 2 + 16}px`;
}

function openEditor() {
  if (!onBusinessFloor() || phase !== "plan" || started) return;
  editing = true;
  document.body.classList.add("is-editing");
  $(".ct-side").hidden = false; // storage is in it, crew or no crew
  logEvent(null, "floor_edit", { at: { ...biz.floor.at }, storage: [...biz.floor.storage] });
  renderEditor();
  scene.aim("plan");
}
$("#editFloorBtn").addEventListener("click", openEditor);

function closeEditor() {
  editing = false; drag = null; quick = false;
  scene.drag(null);
  scene.slotGlow(null);
  scene.factory.blueprint(false);
  scene.factory.hidePeople = false;
  document.body.classList.remove("is-editing");
}
$("#doneEditBtn").addEventListener("click", () => {
  closeEditor();
  logEvent(null, "floor_done", { at: { ...biz.floor.at }, storage: [...biz.floor.storage] });
  relayout();
});

function showShift() {
  const L = level;
  // In a quarter, which shift this is, big enough to see at a glance, with a pip per shift.
  $("#levelName").innerHTML = quarter ? `<span class="ct-shift-of">Shift ${quarter.shift} of ${L.quarter.shifts}<span class="ct-shift-pips">${
    Array.from({ length: L.quarter.shifts }, (_, k) => `<i class="${k + 1 < quarter.shift ? "is-past" : k + 1 === quarter.shift ? "is-now" : ""}"></i>`).join("")}</span></span>` : `Level ${L.id}: ${L.name}`;
}

/** The same shift again on the floor as it's laid out now: same crew, same instructions. */
function relayout() {
  openLevel({ ...level, ...floorLevel(biz) }, { again: true, relaid: true });
}

/** The 3D floor in plan: your machines where the plan has them (with `swap`, where they'd go), no crew. */
function drawPlan(swap = {}) {
  const at = Object.fromEntries(Object.entries(biz.floor.at).map(([k, i]) => [k, SLOTS[i]]));
  const f = scene.factory;
  f.blueprint(true);
  f.hidePeople = true;
  for (const k of Object.keys(f.mach)) if (!at[k] && !ANCHORS[k] && drag?.key !== k) f.removeMachine(k);
  for (const k of Object.keys(at)) if (!f.mach[k]) f.addMachine(k, at[k]);
  f.preview = { ...at, ...swap };
}

/** The floor plan: slots, the bolted-down anchors, your machines where they stand, the storage list. */
function renderEditor() {
  const f = biz.floor;
  drawPlan();
  scene.drag(null, 0, 0, scene.factory.preview);
  scene.slotGlow(null);
  $("#slots").innerHTML = SLOTS.map((p, i) => `<div class="ct-slot" data-slot="${i}"></div>`).join("");
  floor.querySelectorAll(".ct-st").forEach((el) => el.remove());
  ui.stations = {};
  for (const key of Object.keys(ANCHORS)) {
    const el = ui.stations[key] = stationEl(key);
    el.classList.add("is-anchor");
    el.insertAdjacentHTML("beforeend", `<span class="ct-handle">${ICON_LOCK}</span>`);
    el.dataset.tooltip = "Bolted down";
    floor.append(el);
  }
  for (const key of Object.keys(f.at)) {
    const el = ui.stations[key] = stationEl(key);
    el.classList.add("is-movable");
    el.dataset.move = key;
    el.insertAdjacentHTML("beforeend", `<span class="ct-handle">${ICON_MOVE}</span>`);
    floor.append(el);
  }
  const desk = floor.querySelector(".ct-desk");
  if (desk && !desk.querySelector(".ct-handle")) desk.insertAdjacentHTML("beforeend", `<span class="ct-handle">${ICON_LOCK}</span>`);
  placeFloor();
  const fresh = f.fresh ?? [];
  $("#storage").innerHTML = f.storage.length ? f.storage.map((key) => `<div class="ct-stored" data-move="${key}">
      <img src="${machinePic(key)}" alt="" draggable="false">
      <div><b>${nameOf(key)}${fresh.includes(key) ? `<span class="ct-new-tag">New</span>` : ""}</b><span>${STATION_HINTS[key]}. Drag it onto the floor.</span></div>
    </div>`).join("") : `<div class="ct-storage-empty">Nothing in storage. Drag a machine here to take it off the floor.</div>`;
}

/** A station's picture, the way this level has it. */
const machinePic = (key) => pic.machine(kindOf(key), { cap: ["PACK", "BIN"].includes(kindOf(key)) ? capOf(level, key) : undefined, sturdy: (level.wearOf?.[key] ?? RULES.wear) < RULES.wear });

/** Where a drop would land. The machine being dragged keeps the spot you grabbed it by, so it goes in
 *  the slot its base is over; pointing at a standing machine (its middle, its sign) means its slot. */
function dropTarget(e) {
  const { x, y } = scene.floorAt(e.clientX - drag.grab.x, e.clientY - drag.grab.y);
  const over = document.elementFromPoint(e.clientX, e.clientY);
  if (over?.closest(".ct-side")) return { x, y, slot: null, aside: true, storage: !!over.closest(".ct-storage") };
  const i = SLOTS.findIndex((p) => Math.abs(p.x - x) <= 9 && Math.abs(p.y - y) <= 9);
  if (i >= 0) return { x, y, slot: i };
  const pointedAt = Object.values(biz.floor.at).filter((n) => {
    const t = scene.tile(n);
    return n !== drag.from && e.clientX > t.x && e.clientX < t.x + t.w && e.clientY > t.y && e.clientY < t.y + t.h;
  }).sort((m, n) => SLOTS[n].y - SLOTS[m].y); // the one in front first
  return { x, y, slot: pointedAt[0] ?? null };
}

document.addEventListener("pointerdown", (e) => {
  if (!editing) {
    // Before Start, a press on a movable station becomes a drag once the pointer moves a little.
    const st = canMove() && e.button === 0 && e.target.closest(".ct-st.is-quick");
    if (st) { e.preventDefault(); press = { key: st.dataset.key, x: e.clientX, y: e.clientY }; }
    return;
  }
  const src = e.target.closest("[data-move]");
  if (!src) return;
  e.preventDefault();
  startDrag(src, e);
});

/** Pick `src` up: the machine follows the pointer (as a picture while it's over the panel) and the
 *  slots say what a drop would do. */
function startDrag(src, e, at = e) {
  const key = src.dataset.move;
  const ghost = document.createElement("img");
  ghost.className = "ct-drag-ghost";
  ghost.src = machinePic(key);
  document.body.append(ghost);
  src.classList.add("is-lifted");
  const from = biz.floor.at[key] ?? null;
  // How far the pointer is from the middle of the machine's base. One from storage is held by its middle.
  const base = from != null && scene.at(SLOTS[from].x, SLOTS[from].y);
  const grab = base ? { x: at.clientX - base.x, y: at.clientY - base.y } : { x: 0, y: -scene.tile(4).h * 0.3 };
  drag = { key, src, ghost, from, grab };
  document.body.classList.add("is-dragging");
  moveDrag(e);
}

/** A press on the floor that moved far enough: the floor turns to its plan, just for this drag. */
function quickDrag(e) {
  if (!press || Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6) return;
  const { key } = press, at = { clientX: press.x, clientY: press.y };
  press = null;
  if (!canMove()) return;
  scene.hold(true); // the panels change under a drag; the floor mustn't move with them
  editing = quick = true;
  document.body.classList.add("is-editing");
  markMovable();
  logEvent(null, "floor_edit", { at: { ...biz.floor.at }, storage: [...biz.floor.storage], on: "floor" });
  renderEditor();
  startDrag(floor.querySelector(`[data-move="${key}"]`), e, at);
}
document.addEventListener("pointermove", quickDrag);

function moveDrag(e) {
  if (!drag) return;
  const t = dropTarget(e);
  Object.assign(drag.ghost.style, { left: `${e.clientX}px`, top: `${e.clientY}px`, visibility: t.aside ? "visible" : "hidden" });
  const f = scene.factory;
  if (!f.mach[drag.key]) f.addMachine(drag.key, t);
  f.mach[drag.key].visible = !t.aside;
  const swapped = t.slot == null ? null : inSlot(biz.floor, t.slot);
  drawPlan(swapped && swapped !== drag.key && drag.from != null ? { [swapped]: SLOTS[drag.from] } : {});
  scene.drag(drag.key, t.x, t.y, f.preview);
  const glow = {};
  floor.querySelectorAll(".ct-slot").forEach((el) => { el.className = "ct-slot"; el.innerHTML = ""; });
  $("#storage").classList.toggle("is-target", !!t.storage && drag.from != null && !NEVER_STORED.includes(drag.key));
  drag.target = t;
  if (t.slot == null) { scene.slotGlow(glow); return; }
  glow[t.slot] = "target";
  const el = floor.querySelector(`[data-slot="${t.slot}"]`), other = inSlot(biz.floor, t.slot);
  el.classList.add("is-target");
  if (other && other !== drag.key) {
    // Swap: both slots light up, and the other machine shows where it will go (Mike's pick).
    el.classList.add("is-swap");
    el.innerHTML = `<span class="ct-slot-tag">Swap with ${nameOf(other)}</span>`;
    if (drag.from != null) {
      const back = floor.querySelector(`[data-slot="${drag.from}"]`);
      back.classList.add("is-preview");
      back.innerHTML = `<span class="ct-slot-tag">${nameOf(other)} goes here</span>`;
      glow[drag.from] = "back";
    } else if (NEVER_STORED.includes(other)) {
      // Supply can't go to storage, so a machine from storage can't take its slot (decision 88).
      el.classList.remove("is-swap"); el.classList.add("is-refused");
      glow[t.slot] = "refused";
      el.innerHTML = `<span class="ct-slot-tag is-refused">${nameOf(other)} can't go in storage</span>`;
    } else el.innerHTML = `<span class="ct-slot-tag">Swap: ${nameOf(other)} goes to storage</span>`;
  }
  scene.slotGlow(glow);
}
document.addEventListener("pointermove", moveDrag);

document.addEventListener("pointerup", (e) => {
  press = null;
  if (!drag) return;
  const t = dropTarget(e), { key } = drag;
  scene.hold(false);
  drag.ghost.remove();
  document.body.classList.remove("is-dragging");
  if (scene.factory.mach[key]) scene.factory.mach[key].visible = true;
  drag.src.classList.remove("is-lifted");
  $("#storage").classList.remove("is-target");
  drag = null;
  let moved = null;
  if (t.storage) moved = store(biz.floor, key) ? { key, to: "storage" } : null;
  else if (t.slot != null) moved = place(biz.floor, key, t.slot);
  if (moved) logEvent(null, "floor_move", { ...moved, at: { ...biz.floor.at }, storage: [...biz.floor.storage] });
  if (!quick) return renderEditor();
  // A drag on the floor drops you back on the floor, laid out the new way.
  closeEditor();
  quietClicksUntil = performance.now() + 400; // the click this drag ends with isn't a walk
  logEvent(null, "floor_done", { at: { ...biz.floor.at }, storage: [...biz.floor.storage], on: "floor" });
  relayout();
});

// ---------- your business: the contract board ----------

const BUSINESS = LEVELS.find((L) => L.business);
let justSigned = null; // the contract whose signature is being written right now
let picked = []; // contracts picked on the board for the coming quarter

/** Between quarters: pick this quarter's contracts, buy equipment. */
function openBoard() {
  if (!biz) { biz = newBusiness(); biz.id = newRunId(); logEvent(null, "run_start"); }
  playOffers = null; endState = null;
  // A new business is named on its license first; a business that can't go on gets the front page.
  if (!biz.owner) return openLicense();
  const over = outOfBusiness(biz, CANDIDATES);
  if (over) return showGameOver(over);
  picked = [];
  logEvent(null, "board", { business: biz.name, quarter: biz.quarters + 1, funds: Math.floor(biz.money), rep: biz.rep, loans: [...biz.loans],
    crew: biz.crew.map((id) => ({ id, ...pick(robotOf(biz, CANDIDATES.find((c) => c.id === id)), "skills", "attributes", "wage") })),
    offers: board(biz).map((c) => pick(c, "id", "size", "color", "count", "pay", "fullCount", "fullPay", "needs")), last: biz.last });
  setPhase("menu");
  paused = false;
  $("#lessonBar").hidden = true;
  for (const id of ["startScreen", "endScreen", "pauseScreen", "loadScreen"]) $(`#${id}`).classList.add("is-hidden");
  saveNow();
  $("#boardScreen").classList.remove("is-hidden");
  renderBoard();
  showOwnFloor("floor");
}

// ---------- reputation on the board (decisions 78, 79) ----------

const possessive = (name) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);
/** A pie for one pip, filled `thirds` of 3. */
function pieHTML(thirds) {
  if (thirds >= 3) return `<svg class="ct-pie" viewBox="0 0 22 22" aria-hidden="true"><circle class="bg" cx="11" cy="11" r="10"/><circle class="full" cx="11" cy="11" r="10"/></svg>`;
  if (thirds <= 0) return `<svg class="ct-pie" viewBox="0 0 22 22" aria-hidden="true"><circle class="bg" cx="11" cy="11" r="10"/></svg>`;
  const a = (thirds / 3) * 2 * Math.PI, x = 11 + 10 * Math.sin(a), y = 11 - 10 * Math.cos(a);
  return `<svg class="ct-pie" viewBox="0 0 22 22" aria-hidden="true"><circle class="bg" cx="11" cy="11" r="10"/><path d="M11 11V1A10 10 0 ${a > Math.PI ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}Z"/></svg>`;
}
/** Three pies for a reputation, in thirds. */
const piesHTML = (rep) => `<span class="ct-rep-pies">${[0, 1, 2].map((i) => pieHTML(Math.max(0, Math.min(3, rep - i * 3)))).join("")}</span>`;
const offerPct = (rep) => Math.round(offerShare(rep) * 100);
/** Under Funds: the pips, "2⅓ of 3 · offers at 80%", and a warning at one pip. */
function renderRep() {
  const rep = biz.rep ?? REP.max, danger = onTheEdge(rep);
  const el = $("#bizRep");
  el.classList.toggle("is-danger", danger);
  el.classList.toggle("is-full", rep >= REP.max); // green at full reputation (Mike)
  el.innerHTML = `<span class="ct-cash-label">${WORDS.reputation}</span>${piesHTML(rep)}<span class="ct-rep-text">${pipsText(rep)} of 3 · offers at ${offerPct(rep)}%</span>`
    + (danger ? `<span class="ct-rep-warn">One more missed contract and the name ${escapeHTML(biz.name)} is mud.</span>` : "");
  $("#missLine").innerHTML = `Miss any contract: <b>−1 reputation</b>`;
}
/** A contract's boxes and pay as offered, the full numbers struck through beside them when
 *  reputation has lowered them (with Mike's hover lines), and what shipping it wins back. */
function offerNumbers(c) {
  const pct = offerPct(biz.rep ?? REP.max), who = escapeHTML(possessive(biz.name));
  const struck = (full, now, tip, say = String) => (full != null && full !== now ? `<s class="ct-struck" data-tooltip="${tip}">${say(full)}</s>` : "");
  return `<span class="ct-size-count">${c.count} ${c.color === "crate" ? "crates" : "boxes"}${struck(c.fullCount, c.count, `Clients ask for ${pct}% of the ${c.color === "crate" ? "crates" : "boxes"} while ${who} reputation is questionable. Restore reputation for the full ${c.fullCount}.`)}</span>
    <span class="ct-offer-pay">${usd(c.pay)}${struck(c.fullPay, c.pay, `Clients pay ${pct}% while ${who} reputation is questionable. Restore reputation for the full ${usd(c.fullPay)}.`, usd)}</span>
    <span class="ct-rep-gain">Ship it: ${deltaText(gainOf(c))} reputation</span>`;
}

// Under a contract's pay: what you keep of it, if part goes to the lender.
const keepLine = (c) => (biz.loans.length ? `<span class="ct-offer-keep">you keep ${usd(c.pay - repayOf(biz, c.pay))}</span>` : "");

function renderBoard() {
  const pct = `${Math.round(LENDER.share * 100)}%`, now = `${Math.round(shareOf(biz) * 100)}%`;
  // Anything on the board you can't afford yet is greyed out and says how much you're short, the
  // same way everywhere (Recruit, Buy, Training): `short` disables it, `shortNote` says by how much.
  const short = (n) => (biz.money < n ? `disabled data-tooltip="It costs ${usd(n)}, and you have ${money(biz.money)}."` : "");
  const shortNote = (n) => shortNoteFor(n, biz.money);
  $("#bizMoney").textContent = money(biz.money);
  // The most a shift can cost: everyone on it. The real cost shows by Start while you schedule.
  $("#bizCrewCost").innerHTML = biz.crew.length ? `Whole crew <span class="ct-loss">${usd(crewCost(biz, CANDIDATES))}</span> a shift` : "";
  $("#boardTitle").textContent = `Quarter ${biz.quarters + 1}`;
  $("#boardBiz").textContent = biz.name;
  renderRep();
  // How the last quarter went, one quiet line (not in the first quarter).
  const L = biz.last;
  $("#boardLast").hidden = !L;
  if (L) $("#boardLast").innerHTML = `${WORDS.lastQuarter}: ${L.won} of ${L.of} ${L.of === 1 ? "contract" : "contracts"} shipped, <b class="${L.net >= 0 ? "is-in" : "is-out"}">${signed(L.net)}</b>`;
  const shifts = shiftsOf(biz); // quarters ramp from 1 shift to 3 (decision 103)
  $("#boardShifts").textContent = `${shiftsText(shifts)}. ${shifts === 1 ? "Every contract is due at the end of it." : "Every contract is due at the end of the last one."}`;
  // The lender has his own spot beside Funds, from quarter 1 (decision 100), and still peeks out
  // beside anything you can't afford; either one opens his loan slip. What you owe him sits under him.
  const n = biz.loans.length;
  $("#bizOwed").hidden = !n;
  if (n) $("#bizOwed").innerHTML = `<span>Owe the lender ${usd(debtOf(biz))}</span><i> · </i><span>${now} of every contract</span>`; // two lines under him
  // "Can't afford" counts what's left after paying the crew for the whole quarter (decision 94).
  const spendable = biz.money - (biz.crew.length ? crewCost(biz, CANDIDATES) * shifts : 0);
  const peek = (price) => (price > spendable ? lenderPeekHTML() : "");
  // Every shop card's action column has the same two rows, so buttons sit in the same spot.
  const shopAct = (button, price) => `${button}<div class="ct-short-slot">${shortNote(price)}</div><div class="ct-peek-slot">${peek(price)}</div>`;

  // ----- contracts: one card with a small and a large size (take one or neither), and a side one
  const offers = board(biz);
  picked = picked.filter((p) => offers.some((c) => c.id === p.id));
  const isOn = (c) => picked.some((p) => p.id === c.id);
  const small = offers.find((c) => c.size === "small"), large = offers.find((c) => c.size === "large");
  const side = offers.find((c) => c.size === "side"), crates = offers.find((c) => c.size === "crate");
  const blocked = (c) => missingFor(biz, c);
  // A contract is signed on the line, in your hand, then stamped.
  const signLine = (c) => `<span class="ct-sig" aria-hidden="true">${isOn(c) ? `<em>${escapeHTML(biz.owner)}</em>` : "<i>×</i>"}</span>${isOn(c) ? `<span class="ct-signed">Signed</span>` : ""}`;
  const fresh = (c) => (justSigned === c.id ? "is-fresh" : "");
  const size = (c) => `<button type="button" class="ct-size ${isOn(c) ? "is-on" : ""} ${fresh(c)}" data-contract="${c.id}" ${blocked(c) ? "disabled" : ""}>
      <span class="ct-size-name">${c.size === "small" ? "Small" : "Large"}</span>
      ${offerNumbers(c)}${keepLine(c)}${signLine(c)}
    </button>`;
  const offerHead = (color, title, kind) => `<div class="ct-offer-head"><img src="${goodsPic(color)}" alt=""><div class="ct-offer-title"><b>${title}</b><span class="ct-offer-keep">${kind}</span></div></div>`;
  // Every card keeps the same slot at its bottom for its notes, empty or not, so the cards line up.
  const offerFoot = (c, about = "") => `<div class="ct-offer-foot"><div class="ct-offer-note is-bad">${blocked(c)}</div>${
    about || c.needs ? `<span class="ct-offer-keep">${about || "Painted: the supply only gives out red."}</span>` : ""}</div>`;
  $("#offers").classList.toggle("has-crates", !!crates);
  // A contract that comes in one size only (board 1, decision 103; the side contract): one Take it button.
  const single = (c, kind, cls = "is-side") => `
    <div class="ct-offer ${cls} ${isOn(c) ? "is-picked" : ""}">
      ${offerHead(c.color, `${cap(c.color)} boxes`, kind)}
      <div class="ct-sizes"><button type="button" class="ct-size ${isOn(c) ? "is-on" : ""} ${fresh(c)}" data-contract="${c.id}" ${blocked(c) ? "disabled" : ""}>
        <span class="ct-size-name">${isOn(c) ? "Taking it" : "Take it"}</span>
        ${offerNumbers(c)}${keepLine(c)}${signLine(c)}
      </button></div>
      ${offerFoot(c)}
    </div>`;
  $("#offers").innerHTML = `${large ? `<div class="ct-offer ct-pair ${isOn(small) || isOn(large) ? "is-picked" : ""}">
      ${offerHead(small.color, `${cap(small.color)} boxes`, "Pick one size")}
      <div class="ct-sizes">${size(small)}${size(large)}</div>
      ${offerFoot(small)}
    </div>` : single(small, "Contract", "ct-pair is-single")}${side ? single(side, "Side contract") : crates ? "" : sideShutterHTML()}${crates ? `
    <div class="ct-offer is-side ${isOn(crates) ? "is-picked" : ""}">
      ${offerHead("crate", "Crates", "Assembler contract")}
      <div class="ct-sizes"><button type="button" class="ct-size ${isOn(crates) ? "is-on" : ""} ${fresh(crates)}" data-contract="${crates.id}" ${blocked(crates) ? "disabled" : ""}>
        <span class="ct-size-name">${isOn(crates) ? "Taking it" : "Take it"}</span>
        ${offerNumbers(crates)}${keepLine(crates)}${signLine(crates)}
      </button></div>
      ${offerFoot(crates, "Each crate is a red, a blue and a green box.")}
    </div>` : ""}`;
  $("#offers").querySelectorAll("[data-contract]").forEach((b) => b.addEventListener("click", () => {
    const c = offers.find((o) => o.id === b.dataset.contract);
    // Taking one size drops the other: a quarter's contracts never share a color.
    picked = isOn(c) ? picked.filter((p) => p.id !== c.id) : [...picked.filter((p) => p.color !== c.color), c];
    justSigned = isOn(c) ? c.id : null;
    logEvent(null, "pick", { contract: c.id, on: isOn(c), picked: picked.map((p) => p.id) });
    renderBoard();
    justSigned = null;
  }));
  const count = (what, list) => { const n = list.reduce((a, c) => a + c.count, 0); return n ? [`${n} ${what}`] : []; };
  const asked = [...count("boxes", picked.filter((c) => c.color !== "crate")), ...count("crates", picked.filter((c) => c.color === "crate"))].join(" and ");
  $("#boardGo").disabled = !picked.length;
  $("#boardGo").textContent = WORDS.startQuarter;
  $("#boardNote").className = picked.length ? "ct-planbar-note" : "ct-planbar-note ct-pick-first";
  $("#boardNote").textContent = !picked.length ? WORDS.pickFirst
    : `${asked} in ${shiftsText(shifts)}. A contract only pays if all of it ships.`;
  // The quarter at a glance: your money is the budget wages come out of (you don't know them until
  // the shifts run), and what the picked contracts bring in at the end if they all ship.
  const f = forecast(biz, picked);
  const row = (label, v, cls = "", tip = "") => `<span class="${cls}" ${tip ? `data-tooltip="${tip}"` : ""}>${label}</span><b class="${cls}">${v}</b>`;
  $("#forecast").innerHTML = !picked.length ? "" : row("Contracts pay, if they all ship", signed(f.pay), "is-in")
    + (n ? row(`${WORDS.toLender} (${now})`, signed(-f.repay), "is-out")
      + row("You keep", signed(f.gain), "is-total")
      + row(`${WORDS.stillOwed} after`, `${usd(f.debtAfter)}`, "is-out") : "");

  // ----- the shop opens a section a quarter (decision 94): a closed one is a dated shutter
  for (const col of $$("#boardScreen [data-section]")) {
    const part = col.dataset.section, open = isOpen(biz, part);
    col.classList.toggle("is-shut", !open);
    for (const old of col.querySelectorAll(".ct-now-open, .ct-shutter")) old.outerHTML = "";
    if (justOpened(biz, part)) col.querySelector(".ct-board-sec").insertAdjacentHTML("beforeend", `<span class="ct-now-open">${WORDS.nowOpen}</span>`);
    if (!open) col.insertAdjacentHTML("beforeend", shutterHTML(part));
  }

  // ----- recruit: three robots this visit
  $("#recruits").innerHTML = recruitOffers(biz).map((id) => {
    const r = robotOf(biz, CANDIDATES.find((c) => c.id === id)), done = biz.crew.includes(id), price = recruitPrice(biz, id);
    return robotCard(r, { cls: `ct-biz-bot ${done ? "is-done" : ""}`, action: `${done ? `<span class="ct-owned">${CHECK} ${WORDS.recruited}</span>` : `${shopAct(`<button class="ct-btn is-gold" data-recruit="${id}" ${short(price)}>${WORDS.recruit} ${usd(price)}</button>`, price)}`}` });
  }).join("") || `<p class="ct-offer-note">Everyone's already on your crew.</p>`;

  // ----- training: your crew
  $("#crewNote").textContent = `${usd(TRAIN_PRICE)} a skill or trait. Each adds $5 a shift to their pay; a third skill or trait adds ${usd(SKILL_TIER.extra)} more.`;
  $("#bizCrew").innerHTML = biz.crew.map((id) => {
    const r = robotOf(biz, CANDIDATES.find((c) => c.id === id));
    // One Train picker per robot: what's left to learn, and what each adds to their pay.
    const item = (k, isSkill) => {
      const after = isSkill ? wageOf([...r.skills, k], r.attributes) : wageOf(r.skills, [...r.attributes, k]);
      const broke = biz.money < TRAIN_PRICE;
      return `<button class="ct-train-item" data-train="${id}:${k}" ${broke ? short(TRAIN_PRICE) : `data-tooltip="${(isSkill ? SKILLS : ATTRIBUTES)[k].tip}"`}><img src="${isSkill ? pic.tool(k) : pic.robot({ color: "#b9bfd0", skills: [], attributes: [k] })}" alt="">${(isSkill ? SKILLS : ATTRIBUTES)[k].label}<span>${signed(after - r.wage)} a shift${broke ? ` · ${shortNote(TRAIN_PRICE)}` : ""}</span></button>`;
    };
    const skills = trainableNow(biz).filter((k) => !r.skills.includes(k)), traits = TRAINABLE_ATTRS.filter((k) => !r.attributes.includes(k));
    const open = trainOpen === id;
    const menu = !open ? "" : `<div class="ct-train-menu">${skills.length ? `<div class="ct-train-head">Skills · ${usd(TRAIN_PRICE)} each</div>${skills.map((k) => item(k, true)).join("")}` : ""}${
      traits.length ? `<div class="ct-train-head">Traits · ${usd(TRAIN_PRICE)} each</div>${traits.map((k) => item(k, false)).join("")}` : ""}</div>`;
    // Nothing in the list affordable (everything costs the same): the Train button itself is
    // greyed out with the same "short" note as Recruit and Buy.
    const picker = skills.length + traits.length
      ? `<div class="ct-train-pick">${shopAct(`<button class="ct-btn is-quiet ct-train-open ${open ? "is-on" : ""}" data-train-open="${id}" aria-expanded="${open}" ${short(TRAIN_PRICE)}>Train ${CHEVRON_DOWN}</button>`, TRAIN_PRICE)}${menu}</div>`
      : `<span class="ct-owned">Knows everything</span>`;
    return robotCard(r, { cls: "ct-biz-bot ct-trainee", blurb: false, action: picker });
  }).join("");

  // ----- machines: three this visit, and what's on your floor
  const mine = [...biz.machines.map((x) => STATIONS[x.key].label), ...biz.upgrades.map((id) => SHOP.find((m) => m.id === id).name)];
  $("#machines").innerHTML = machineOffers(biz).map((m) => {
    // A floor machine you can still buy a second of stays buyable; it's "bought" only once you can't.
    const done = biz.boughtNow.includes(m.id) && !(m.station && canAdd(biz, m));
    const second = m.station && biz.machines.some((x) => SHOP.find((y) => y.id === x.id).kind === m.kind) ? STATIONS[`${m.station}_2`].label : "";
    return `<div class="ct-biz-bot ct-machine ${done ? "is-done" : ""}">
      <img class="ct-face" src="${shopPic(m)}" alt=""><div><div><b>${m.name}</b></div><div class="ct-biz-blurb">${m.blurb}${second && ` This one is ${second}.`}</div></div>
      <div class="ct-biz-act">${done ? `<span class="ct-owned">${CHECK} ${WORDS.bought}</span>` : `${shopAct(`<button class="ct-btn is-gold" data-buy="${m.id}" ${short(m.price)}>Buy ${usd(m.price)}</button>`, m.price)}`}</div>
    </div>`;
  }).join("") + `<p class="ct-offer-note">${WORDS.ownedSoFar}: ${mine.length ? mine.join(", ") : "nothing yet"}.</p>`;

  $("#boardScreen").querySelectorAll("[data-recruit]").forEach((b) => b.addEventListener("click", () => {
    if (recruit(biz, b.dataset.recruit)) { logEvent(null, "recruit", { robot: b.dataset.recruit, funds: Math.floor(biz.money) }); renderBoard(); }
  }));
  $("#boardScreen").querySelectorAll("[data-buy]").forEach((b) => b.addEventListener("click", () => {
    if (buy(biz, b.dataset.buy)) { logEvent(null, "buy", { machine: b.dataset.buy, funds: Math.floor(biz.money) }); renderBoard(); }
  }));
  $("#boardScreen").querySelectorAll("[data-train]").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    const [id, k] = b.dataset.train.split(":");
    if (train(biz, CANDIDATES.find((c) => c.id === id), k)) { logEvent(null, "train", { robot: id, learned: k, funds: Math.floor(biz.money) }); trainOpen = null; renderBoard(); }
  }));
  placeTrainMenu();
  $$("#boardScreen .ct-biz-bot .ct-skills").forEach(fitTags);
  bindLenders();
  $("#boardScreen").querySelectorAll("[data-train-open]").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    trainOpen = trainOpen === b.dataset.trainOpen ? null : b.dataset.trainOpen;
    renderBoard();
  }));
}
/** What a shop item looks like: the machine you get, or the machines it makes bigger. */
const shopPic = (m) => (m.station ? pic.machine(kindOf(m.station), { sturdy: m.wear < RULES.wear }) : m.caps?.PACK ? pic.machine("PACK", { cap: m.caps.PACK }) : pic.machine("BIN", { cap: m.caps?.BIN }));
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// The closed sections' notices, in the game's official voice (Pam's mocks, decision 94).
const SHUTTERS = {
  recruit: { name: "Recruiting office", line: "Applicants are still reading their instructions.", tilt: -2 },
  machines: { name: "Machine showroom", line: "The paint machine is still drying.", tilt: 1.5 },
  training: { name: "Training room", line: "The instructor is having a think.", tilt: -1.5 },
};
const shutterHTML = (part) => `<div class="ct-shutter"><div class="ct-notice" style="--tilt:${SHUTTERS[part].tilt}deg"><b>${SHUTTERS[part].name}</b><span class="ct-opens">Opens quarter ${OPENS[part] + 1}</span><p>${SHUTTERS[part].line}</p></div></div>`;
// Before side contracts start (quarters 1 and 2), their column is a closed shutter like the shop's,
// so the contract card keeps its width on every board (Mike picked this on the canvas, 2026-12-04).
const sideShutterHTML = () => `<div class="ct-shutter is-side" data-side-shutter><div class="ct-notice" style="--tilt:1.5deg"><b>Side contracts</b><span class="ct-opens">Opens quarter ${SIDE_FROM + 1}</span><p>The other clients are still checking your reputation.</p></div></div>`;
const lenderPeekHTML = () => `<button type="button" class="ct-lender-peek" data-lender><img src="${pic.lender()}" alt="${WORDS.lender}"><span>${WORDS.needMoney}</span></button>`;

// The lender's loan slip, opened from whichever peek you clicked (`slipAt`, its index among the ones
// on this screen): on the board between quarters, or by Start between shifts when you're short.
let slipAt = null;
const boardIsUp = () => !$("#boardScreen").classList.contains("is-hidden");
const lenders = () => $$(`${boardIsUp() ? "#boardScreen" : "#crewReady"} [data-lender]`);
function bindLenders() {
  for (const b of lenders()) {
    if (b.dataset.bound) continue; // the spot by Funds stays put across renders
    b.dataset.bound = "1";
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      const i = lenders().indexOf(b);
      slipAt = slipAt === i ? null : i;
      renderSlip();
    });
  }
  renderSlip();
}
/** Take loan `i`, on the board or between shifts. */
function takeLoan(i) {
  const board = boardIsUp();
  if (!board && (phase !== "plan" || !quarter)) return;
  if (!(board ? borrow(biz, i) : borrowForShift(biz, level, quarter, i))) return;
  logEvent(null, "borrow", { amount: LENDER.amounts[i], funds: Math.floor(board ? biz.money : quarter.money), loans: [...biz.loans], ...(board ? {} : { beforeShift: quarter.shift }) });
  slipAt = null;
  if (board) return renderBoard();
  renderSlip();
  renderReady();
  saveNow();
}
function renderSlip() {
  const slip = $("#lenderSlip"), peeks = lenders();
  const at = slipAt == null ? null : peeks[slipAt];
  slip.hidden = !at;
  if (!at) { slipAt = null; return; }
  const n = biz.loans.length, now = `${Math.round(shareOf(biz) * 100)}%`, share = `${Math.round(LENDER.share * 100)}%`;
  // Mike, 2026-11-19: no subtitle and no fee sentence (the buttons say it), but keep the 10% line.
  const line = n >= LENDER.max
    ? `"I'm not lending you any more money until you pay up, deadbeat! You owe me <b>${usd(debtOf(biz))}</b>, and I take <b>${now}</b> of every contract you finish until you're paid up."`
    : n ? `"You owe me <b>${usd(debtOf(biz))}</b>, and I take <b>${now}</b> of every contract you finish until you're paid up. Another loan takes ${share} more."`
    : `"I take ${share} of every contract you finish until you're paid up."`;
  slip.innerHTML = `<div class="ct-slip-head"><img src="${pic.lender()}" alt=""><b>${WORDS.lender}</b></div><p>${line}</p>`
    + LENDER.amounts.map((a, i) => `<button class="ct-btn is-gold" data-loan="${i}" ${n >= LENDER.max ? `disabled data-tooltip="You have ${LENDER.max} loans, the most he'll give."` : ""}>Borrow ${usd(a)} · pay back ${usd(payBackOf(a))}</button>`).join("")
    + `<button type="button" class="ct-slip-no" data-slip-close>Not now</button>`;
  slip.querySelectorAll("[data-loan]").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    takeLoan(+b.dataset.loan);
  }));
  slip.querySelector("[data-slip-close]").addEventListener("click", (e) => { e.stopPropagation(); slipAt = null; renderSlip(); });
  // Above the peek, its tail pointing at him; below if there's no room. By Start it stays left of the
  // plan bar's right edge, so it never covers the crew panel (Pam).
  const board = boardIsUp(), r = (board ? at : at.querySelector("img")).getBoundingClientRect(), h = slip.offsetHeight, w = slip.offsetWidth;
  const face = board ? r.left + 13 : r.left + r.width / 2, edge = board ? innerWidth - 8 : $(".ct-planbar").getBoundingClientRect().right;
  const above = r.top - 14 - h >= 8;
  const left = Math.max(8, Math.min(edge - w, face - 40));
  slip.classList.toggle("is-below", !above);
  slip.style.top = `${above ? r.top - 14 - h : r.bottom + 14}px`;
  slip.style.left = `${left}px`;
  slip.style.setProperty("--tail", `${Math.max(12, face - left - 10)}px`);
}
document.addEventListener("click", (e) => { if (slipAt != null && !e.target.closest?.("#lenderSlip, [data-lender]")) { slipAt = null; renderSlip(); } });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && slipAt != null) { slipAt = null; renderSlip(); } });
addEventListener("resize", () => slipAt != null && renderSlip());

/** Just these fields of an object, for the log. */
const pick = (o, ...keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

// The web build has no server to write logs to: a small "Download log" link saves this browser's
// play log to send after a playtest (decision 83). Also with ?log on any build.
$("#downloadLog").hidden = !(BACKEND === "openrouter" || new URLSearchParams(location.search).has("log"));
$("#downloadLog").addEventListener("click", () => { logEvent(null, "download_log"); downloadLog(); });

// ---------- a new business: the license (decision 74) ----------

/** Shrink an input's font so its text (or placeholder) fits its width, between `max` and `min` px. */
const measure = document.createElement("canvas").getContext("2d");
function fitInput(el, max, min) {
  el.style.fontSize = `${max}px`;
  const cs = getComputedStyle(el);
  measure.font = `${cs.fontStyle} ${cs.fontWeight} ${max}px ${cs.fontFamily}`;
  const text = el.value || el.placeholder;
  const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 4;
  const w = measure.measureText(cs.textTransform === "uppercase" ? text.toUpperCase() : text).width;
  el.style.fontSize = `${Math.max(min, Math.min(max, Math.floor(max * room / Math.max(1, w))))}px`;
}
/** Shrink the headline until every word fits its column and the whole page fits the window. */
function fitHeadline() {
  const hl = $("#paperHeadline"), paper = $("#gameoverPaper");
  for (let size = 46; size >= 24; size -= 2) {
    hl.style.fontSize = `${size}px`;
    if (hl.scrollWidth <= hl.clientWidth + 1 && paper.scrollHeight <= paper.clientHeight + 1) return;
  }
}
const fitLicense = () => { fitInput($("#licenseName"), 38, 15); fitInput($("#licenseOwner"), 30, 13); };
const LENDER_LINES = { before: "Sign at the bottom.", after: "Lovely name. I'll remember it." };

function openLicense() {
  setPhase("menu");
  for (const id of ["startScreen", "endScreen", "pauseScreen", "boardScreen", "gameoverScreen"]) $(`#${id}`).classList.add("is-hidden");
  $("#licenseName").value = randomBusinessName();
  $("#licenseOwner").value = "";
  $("#licenseCapital").textContent = `capital: ${usd(START_MONEY)}`;
  $("#licenseStamp").classList.remove("is-stamped");
  for (const el of $$("#licenseScreen input, #licenseScreen button")) el.disabled = false;
  $("#licenseLender").textContent = `"${LENDER_LINES.before}"`;
  checkLicense();
  document.body.classList.add("is-quiet");
  $("#licenseScreen").classList.remove("is-hidden");
  showOwnFloor("license");
  scene.factory.setName($("#licenseName").value);
  fitLicense();
  document.fonts.ready.then(fitLicense); // measure again once the license's fonts have loaded
  $("#licenseOwner").focus();
}
/** Open for business waits for both names, and says which one is missing. */
function checkLicense() {
  const name = $("#licenseName").value.trim(), owner = $("#licenseOwner").value.trim();
  const why = !name ? "Name your business first." : !owner ? "Sign your name as the owner first." : "";
  $("#licenseGo").disabled = !!why;
  $("#licenseWhy").textContent = why;
  return !why;
}
// Your name for it goes up on the building as you type.
const paintSign = () => scene.factory.setName($("#licenseName").value.trim());
$("#licenseName").addEventListener("input", () => { checkLicense(); fitLicense(); paintSign(); });
$("#licenseOwner").addEventListener("input", () => { checkLicense(); fitLicense(); });
document.fonts.addEventListener?.("loadingdone", () => { if (!$("#licenseScreen").classList.contains("is-hidden")) fitLicense(); });
$("#licenseDice").addEventListener("click", () => { $("#licenseName").value = randomBusinessName($("#licenseName").value); checkLicense(); fitLicense(); paintSign(); });
$("#licenseForm").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!checkLicense() || $("#licenseStamp").classList.contains("is-stamped")) return;
  biz.name = $("#licenseName").value.trim();
  biz.owner = $("#licenseOwner").value.trim();
  logEvent(null, "license", { business: biz.name, owner: biz.owner });
  for (const el of $$("#licenseScreen input, #licenseScreen button")) el.disabled = true;
  $("#licenseWhy").textContent = "";
  // The lender stamps it, then you're on the board.
  $("#licenseStamp").classList.add("is-stamped");
  $("#licenseLender").textContent = `"${LENDER_LINES.after}"`;
  setTimeout(() => { $("#licenseScreen").classList.add("is-hidden"); document.body.classList.remove("is-quiet"); openBoard(); }, LICENSE_STAMP_MS);
});
const LICENSE_STAMP_MS = 900;

// ---------- out of business: the paper lands on your floor (decision 74) ----------

// The panel says why in terms of reputation, whatever ended the run (Mike, decision 76): going
// under is the business's name being ruined, not a bank balance.
const REPUTATION_GONE = (b) => `The name ${b.name} is mud. No client in the Widget District will sign another contract with it.`;
const GAMEOVER_WHY = { broke: REPUTATION_GONE, reputation: REPUTATION_GONE };
/** The run is over. `reason` is a key of GAMEOVER_WHY; reputation will trigger it too, later. */
function showGameOver(reason) {
  setPhase("menu");
  for (const id of ["startScreen", "endScreen", "pauseScreen", "boardScreen", "licenseScreen"]) $(`#${id}`).classList.add("is-hidden");
  const b = biz;
  $("#paperQuarter").textContent = `Quarter ${b.quarters + 1}`;
  const hl = headline(reason, b.name, b.quarters + b.wins);
  // Which photo the paper runs: its own seed, so it doesn't always pair with the same headline.
  // (window.ct.photoSeed picks one in tests and screenshots.)
  const photo = ownerPhoto(window.ct?.photoSeed ?? b.quarters * 3 + b.taken + b.wins * 2);
  $("#paperHeadline").textContent = hl;
  if (b.id) deleteRun(b.id); // a run that ends leaves the list after its newspaper
  logEvent(null, "gameover", { reason, headline: hl, photo: photo.face, quarters: b.quarters, wins: b.wins, taken: b.taken, best: b.best, revenue: b.revenue, costs: b.costs, funds: Math.floor(b.money), owed: debtOf(b), rep: b.rep });
  $("#paperPhoto").innerHTML = ownerHeadSVG(photo.face);
  $("#paperCaption").textContent = photo.caption(b.name);
  $("#paperColumn").textContent = (b.wins ? `${b.name} shipped ${b.wins} of ${b.taken} contracts in ${b.quarters} ${b.quarters === 1 ? "quarter" : "quarters"} of business. `
    : `${b.name} never shipped a contract. `) + `Robots on the floor declined to comment, as commenting was not part of their instructions.`;
  $("#gameoverWhy").textContent = GAMEOVER_WHY[reason](b);
  const rows = [["Quarters survived", b.quarters], ["Contracts shipped", b.taken ? `${b.wins} of ${b.taken}` : "None"],
    ...(b.best != null ? [["Best quarter", signedText(b.best), b.best < 0 ? LOSS : GAIN]] : []),
    ["Total revenue", `${usd(Math.round(b.revenue ?? 0))}`, GAIN], ["Total costs", `${usd(Math.round(b.costs ?? 0))}`, LOSS],
    [WORDS.fundsLeft, money(b.money), GAIN], ["Owed the lender", `${usd(debtOf(b))}`, debtOf(b) ? LOSS : ""]];
  $("#gameoverStats").innerHTML = rows.map(([l, v, cls = ""]) => `<div><span>${l}</span><b class="${cls}">${v}</b></div>`).join("");
  document.body.classList.add("is-quiet");
  $("#gameoverScreen").classList.remove("is-hidden");
  showOwnFloor("floor");
  fitHeadline();
  document.fonts.ready.then(fitHeadline);
}
$("#gameoverNew").addEventListener("click", () => { $("#gameoverScreen").classList.add("is-hidden"); document.body.classList.remove("is-quiet"); newRun(); });
$("#gameoverMenu").addEventListener("click", () => { $("#gameoverScreen").classList.add("is-hidden"); document.body.classList.remove("is-quiet"); showMenu(); });
// The open Train picker (a robot id), if any. A click anywhere else or Escape closes it.
let trainOpen = null;
const CHEVRON_DOWN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const closeTraining = () => { if (trainOpen) { trainOpen = null; renderBoard(); } };
/** The open Train menu floats over the board (fixed), under its button, or above it when there's
 *  no room below, so the Training column's scroll box never cuts it off. */
function placeTrainMenu() {
  const menu = $(".ct-train-menu");
  if (!menu) return;
  const r = menu.parentElement.querySelector(".ct-train-open").getBoundingClientRect();
  const h = menu.offsetHeight, w = menu.offsetWidth;
  const below = r.bottom + 6 + h <= innerHeight - 8;
  menu.style.top = `${below ? r.bottom + 6 : Math.max(8, r.top - 6 - h)}px`;
  menu.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.right - w))}px`;
}
document.addEventListener("scroll", () => trainOpen && closeTraining(), true);
addEventListener("resize", () => placeTrainMenu());
document.addEventListener("click", (e) => { if (trainOpen && !e.target.closest?.(".ct-train-pick")) closeTraining(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeTraining(); });
$("#boardMenuBtn").addEventListener("click", () => showMenu());
$("#boardGo").addEventListener("click", () => {
  if (!picked.length) return;
  // In the order the board lists them, so the tickets on the floor match the board.
  const offers = board(biz).filter((c) => picked.some((p) => p.id === c.id));
  logEvent(null, "quarter_start", { quarter: biz.quarters + 1, contracts: offers.map((c) => pick(c, "id", "size", "color", "count", "pay")), funds: Math.floor(biz.money), rep: biz.rep });
  playOffers = offers;
  openLevel(quarterLevel(BUSINESS, biz, offers, CANDIDATES), { keepCrew: true });
});

// A shift of the quarter ended: everything shipped, there's another shift, or the quarter's over.
// At the end each contract that shipped in full pays, and part of it goes to the lender if you owe him.
function endBusinessShift(won, last, done, total, shippedBefore) {
  const cs = level.contracts, n = quarter.shift, of = level.quarter.shifts;
  logEvent(game.t, "end", { won, contracts: cs.map((c) => c.id), quarter: { shift: n, of }, shipped: `${done}/${total}`, labor: Math.round(game.laborCost), money: Math.floor(quarter.money), crew: crewSummary() });
  const over = won || last;
  const loansAfter = [...biz.loans]; // payouts takes the lender's cut out of these
  const pays = payouts(cs, quarter.done, loansAfter);
  const owedAfter = over ? loansAfter.reduce((a, l) => a + l, 0) : 0;
  const paid = pays.reduce((a, p) => a + p.pay, 0), cut = pays.reduce((a, p) => a + p.cut, 0);
  const shipped = pays.filter((p) => p.won).length;
  $("#endTitle").textContent = won ? (n < of ? "Quarter over early" : "Every contract shipped") : over ? "Quarter over" : `Shift ${n} done`;
  const shiftsLeft = of - n;
  quarter.payout = over ? paid - cut : 0;
  $("#endNote").textContent = won ? earlyLine(n, of)
    : over ? (shipped ? `${shipped} of ${cs.length} contracts shipped in full and paid. ${cs.length - shipped === 1 ? "The other pays nothing." : "The others pay nothing."}` : "No contract shipped in full, so nobody pays.")
    : `${shiftsLeft} ${shiftsLeft === 1 ? "shift" : "shifts"} left. Your crew and their instructions stay; change who's on the shift before the next one if you like.`;
  // Each contract: its ticket, what shipped of it, and (at the end) what it paid.
  // On the quarter card the stamps land one after another once the card is up (STAMP_MS apart).
  const rows = `<div class="ct-end-contracts">${pays.map((p, i) => `<div class="ct-end-contract ${p.won ? "is-done" : over ? "is-missed" : ""} ${over ? "has-stamp" : ""}" style="--d:${STAMP_START_MS + i * STAMP_MS}ms">
      ${ticketHTML(p.c.color, p.c.count)}<span>${Math.min(quarter.done[i], p.c.count)} of ${p.c.count} shipped</span>
      ${over ? `<span class="ct-stamp ${p.won ? "is-shipped" : "is-missed"}">${p.won ? `Shipped ${deltaText(gainOf(p.c))}` : `Missed ${deltaText(-REP.miss)}`}</span>` : ""}
      <b>${p.won ? `${usd(p.c.pay)}` : over ? "$0" : `pays ${usd(p.c.pay)}`}</b></div>`).join("")}</div>`;
  // The quarter card adds up the whole quarter; a shift card says what that shift did.
  const crewPayAll = Math.round(level.quarter.budget - quarter.money), borrowed = quarter.borrowed ?? 0;
  const stats = over ? [["Paid", `${usd(paid)}`], [`${WORDS.crewPay}, all shifts`, `${usd(crewPayAll)}`], ...(cut ? [[WORDS.toLender, `${usd(cut)}`]] : []), [WORDS.funds, money(quarter.money + paid - cut)]]
    : [[`Shipped ${WORDS.thisShift.toLowerCase()}`, `${done - shippedBefore}`], [`${WORDS.crewPay} ${WORDS.thisShift.toLowerCase()}`, `${usd(Math.round(game.laborCost))}`, LOSS], [WORDS.funds, money(quarter.money), GAIN]];
  const repBefore = biz.rep ?? REP.max, repAfter = afterQuarter(repBefore, pays);
  if (over) setEndStats(rows + recapHTML({ start: level.quarter.budget - borrowed, borrowed, paid, cut, crew: crewPayAll, rep: [repBefore, repAfter], owed: owedAfter }), []);
  else setEndStats(rows, stats);
  // Left here, Continue picks up at the next shift, or settles the quarter if it's over.
  const after = { ...quarter, done: [...quarter.done], shift: over ? n : n + 1 };
  after.start = { money: after.money, done: [...after.done] };
  endState = { offers: playOffers ?? cs, quarter: after, over };
  saveNow();
  const btns = over ? [["board", WORDS.toBoard, true]]
    : [["next", "Next shift", true], ["restart", WORDS.replayShift]];
  $("#endBtns").innerHTML = btns.map(([go, text, gold]) => `<button class="ct-btn ${gold ? "is-gold" : "is-quiet"}" data-go="${go}">${text}</button>`).join("")
    + `<button class="ct-btn is-quiet" data-go="menu">${WORDS.mainMenu}</button>`;
  $("#endBtns").querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
    logEvent(null, "end_card", { go: b.dataset.go });
    if (b.dataset.go === "menu") showMenu();
    else if (b.dataset.go === "board") {
      const before = { funds: Math.floor(level.quarter.budget - borrowed), rep: biz.rep };
      settle(biz, cs, quarter.done, quarter.money);
      logEvent(null, "quarter_settle", { quarter: biz.quarters, before, after: { funds: Math.floor(biz.money), rep: biz.rep }, crewPay: Math.round(level.quarter.budget - quarter.money), ...(borrowed ? { borrowed } : {}),
        contracts: payouts(cs, quarter.done).map((p, i) => ({ id: p.c.id, count: p.c.count, shipped: quarter.done[i], won: p.won, pay: p.pay })), last: biz.last, loans: [...biz.loans] });
      openBoard();
    }
    else openLevel(level, { again: true, shift: b.dataset.go });
  }));
  $("#endScreen").classList.remove("is-hidden");
}

/**
 * The quarter's recap under the contracts, read top to bottom like a receipt: what you started with,
 * what came in and went out (no $0 lines), the budget now, and the quarter's result. Lines tally in
 * one after another; a click on the card shows them all at once (Pam's spec, decision 72).
 */
function recapHTML({ start, borrowed = 0, paid, cut, crew, rep, owed = 0 }) {
  const net = paid - cut - crew, now = start + borrowed + net; // a loan isn't earnings
  const lender = `<img class="ct-recap-face" src="${pic.lender()}" alt="">`;
  const lines = [
    [WORDS.startedWith, money(start), "is-in"],
    ...(borrowed ? [[WORDS.borrowed, signed(borrowed), "is-in"]] : []),
    ...(paid ? [[WORDS.contractsPaid, signed(paid), "is-in"]] : []),
    ...(cut ? [[`${WORDS.lendersCut} ${lender}`, signed(-cut), "is-out"]] : []),
    ...(crew ? [[WORDS.crewPayAll, signed(-crew), "is-out"]] : []),
    [WORDS.fundsNow, money(now), "is-total"],
    // What's left on your loans, fee included, after the lender's cut (not money you have).
    ...(owed ? [[WORDS.stillOwed, `${usd(owed)}`, "is-out"]] : []),
  ];
  const row = ([l, v, cls], i) => `<span class="${cls}" style="--i:${i}">${l}</span><b class="${cls}" style="--i:${i}">${v}</b>`;
  const [before, after] = rep ?? [REP.max, REP.max], i = lines.length;
  const repRow = `<div class="ct-recap-rep" style="--i:${i + 1}"><span>${WORDS.reputation}</span><span class="ct-rep-pies">${piesHTML(before)}<span class="arrow">→</span>${piesHTML(after)}</span></div>
    <div class="ct-recap-next ${ruined(after) ? "is-out" : ""}" style="--i:${i + 1}">${ruined(after) ? `No client will sign with ${escapeHTML(biz.name)} again.` : `Next quarter: offers at ${offerPct(after)}% of size and pay`}</div>`;
  return `<div class="ct-recap">${lines.map(row).join("")}
    <div class="ct-recap-net ${net >= 0 ? "is-in" : "is-out"}" style="--i:${i}">${WORDS.thisQuarter} <b>${signed(net)}</b></div>${repRow}</div>`;
}
$("#endScreen").addEventListener("click", () => { $(".ct-recap")?.classList.add("is-shown"); $("#endStats").classList.add("is-shown"); });
const STAMP_START_MS = 450, STAMP_MS = 450;

function setPaused(p) {
  if (p !== paused) logEvent(game?.t ?? null, p ? "pause" : "resume");
  paused = p;
  keysDown.clear();
  if (game) playerSteer(game, 0, 0);
  // Leaving a run's shift once it's going starts it over: say so by the button.
  $("#leaveNote").hidden = !(phase === "run" && level?.contracts);
  $("#pauseScreen").classList.toggle("is-hidden", !p);
}

$("#pauseBtn").addEventListener("click", () => { if ((phase === "run" && !game.over) || phase === "plan") setPaused(!paused); });
$("#resumeBtn").addEventListener("click", () => setPaused(false));
// The pause card sits on the floor; clicks on it aren't moves on the floor.
$("#pauseScreen").addEventListener("click", (e) => e.stopPropagation());
$("#restartBtn").addEventListener("click", () => { logEvent(game?.t ?? null, "restart_shift"); openLevel(level, { again: true }); });
$("#menuBtn").addEventListener("click", () => showMenu());

applyWords();
$$("[data-pic]").forEach((el) => { el.src = pic[el.dataset.pic](); });
// The camera makes room for whatever is docked at the bottom and the crew panel.
new ResizeObserver(() => { if (phase === "plan" && scene.shot === "floor") scene.aim("floor"); }).observe($(".ct-dock"));
renderMenu();
showDemo("menu", true);
// The signs are painted with the game's font, so they're painted again once it has loaded.
document.fonts.load('400 40px "Bowlby One"').then(() => scene.repaint());
initAccess();
// Tests and quick checks open a level directly: ?level=3 (7 is your business's board).
{
  const n = +new URLSearchParams(location.search).get("level");
  if (n) openLevelById(n);
}
requestAnimationFrame(frame);

// While iterating locally: if the game's files change after this tab loaded, say so, so an old tab
// doesn't quietly keep running old code. (No server on a web build: the fetch fails and nothing shows.)
(async () => {
  const version = () => fetch("/api/version", { cache: "no-store" }).then((r) => r.json()).then((j) => j.version);
  let loaded;
  try { loaded = await version(); } catch { return; }
  setInterval(async () => {
    try {
      if ((await version()) !== loaded && !$("#staleBanner")) {
        showStale();
      }
    } catch { /* server restarting */ }
  }, 4000);
})();

function showStale() {
  const b = document.createElement("div");
  b.id = "staleBanner";
  b.className = "ct-stale";
  b.innerHTML = `The game was updated since this tab opened. <button class="ct-btn is-gold" type="button">Reload</button>`;
  b.querySelector("button").addEventListener("click", () => location.reload());
  document.body.append(b);
}

// Test hook: drive the game from Playwright or the console.
window.ct = {
  get game() { return game; }, get phase() { return phase; }, get started() { return started; }, get quarter() { return quarter; },
  openLevel: (n) => openLevel(LEVELS[n - 1]), goLevel: (n) => openLevelById(n), saveNow, listRuns, resumeRun, showMenu, openLoad, startTutorial, newRun,
  step: (dt) => { if (started) { step(game, dt); hear(footstepCues(game, feet)); } handleEvents(); render(); },
  get heard() { return heard; }, get soundOn() { return soundOn; },
  give: (id, text) => giveInstructions(worker(id), text), say: (id, text) => message(worker(id), "message", text),
  setPaused, showShift, begin: () => begin({ force: true }), startBlocker: () => startBlocker(), thinking: (id, d) => setThinking(worker(id), d), hire, playerActions, openBoard, renderBoard, get biz() { return biz; }, set biz(b) { biz = b; },
  buy: (id) => buy(biz, id), borrow: (i) => borrow(biz, i), paintChoices: (c) => paintChoices(c), openEditor, closeEditor, relayout, get editing() { return editing; }, get level() { return level; },
  showGameOver: (r) => showGameOver(r), license: (name, owner) => { if (!biz) biz = newBusiness(); biz.name = name; biz.owner = owner; },
  scene, // where things are on the screen, for the tests
  useFakeLlm, // e2e: answer model calls without a model
  worker: (id) => worker(id), message: (id, kind, text) => message(worker(id), kind, text), bubble: (id, text, o) => bubble(worker(id), text, o),
  ask: (id, text) => { goToDesk(game, worker(id), text); deskMessage(worker(id), text); }, showStale,
};
// The gallery: ?case=<id> opens the game already in one state (src/cases.js).
const staged = new URLSearchParams(location.search).get("case");
if (staged) import("./cases.js").then((m) => m.play(staged, window.ct));
