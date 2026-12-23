// The gallery page (gallery.html): every 3D model, alive, and every state of the game's screens and
// actions. The models are the game's own (models.js, posed by factory.js), and each screen is the
// real game opened on one of the cases in cases.js, so nothing here can drift from the game.
import * as T from "three";
import * as M from "./models.js";
import { poseBot } from "./factory.js";
import { CANDIDATES, SKILLS, ATTRIBUTES } from "./brains.js";
import { COLORS } from "./sim.js";
import { GROUPS } from "./cases.js";

const $ = (q) => document.querySelector(q);
const word = (s) => s[0].toUpperCase() + s.slice(1);

// ---------- the models ----------
const gray = "#9aa7bb";
/** Someone who can stand, walk, carry and work. */
const person = (name, note, make) => ({ name, note, make() {
  const g = make(), b = { g, x: 0, z: 0, yaw: 0, walk: 0, jump: 0, blink: 2, mark: null }, held = M.box("red");
  held.scale.setScalar(1.2); held.userData.build(1);
  const o = M.group(g, held);
  return { o, tick(dt, t, state) {
    b.mark = state === "Thinking" ? "?" : null;
    if (state === "Jumping" && b.jump <= 0) b.jump = 1;
    const up = state === "Carrying";
    poseBot(b, { dt, t, v: ["Walking", "Carrying"].includes(state) ? 2.4 : 0, moving: ["Walking", "Carrying"].includes(state), work: state === "Working", up });
    held.visible = up; held.position.set(0, g.position.y + 1.33, 0.04);
  } };
} });
/** A machine, with what its states put on it. */
const machine = (name, note, make, { stock = [], building, paints } = {}) => ({ name, note, make() {
  const m = make(), o = M.group(m), items = stock.map((s, i) => {
    const it = s(), sl = m.slots[i];
    it.position.set(sl.x, sl.y, sl.z); it.scale.setScalar(m.slots.length > 6 ? 0.8 : (m.scale5 ?? 1)); it.userData.build?.(1);
    o.add(it);
    return it;
  });
  const made = building && building(), painted = paints && M.widget("blue");
  if (made) { const sl = m.slots[0]; made.position.set(sl.x, sl.y, sl.z); o.add(made); }
  if (painted) { painted.position.set(m.table.x, m.table.y, m.table.z); painted.scale.setScalar(1.45); o.add(painted); }
  return { o, tick(dt, t, state) {
    const work = state === "Working";
    m.tick({ dt, t, wear: state === "Worn out" ? 100 : state === "Half worn" ? 50 : 0, busy: work && made ? 0 : null, work: work && paints ? "blue" : undefined, poke: work && !made && !paints && t % 2 < dt });
    items.forEach((it) => { it.visible = state !== "Empty" && !(work && (made || paints)); });
    if (made) { made.visible = work; made.userData.build((t / 2) % 1); }
    if (painted) { painted.visible = work; painted.rotation.y = t * 7; }
  } };
} });
const still = (name, note, make, { spin = 0, tick } = {}) => ({ name, note, make() { const o = make(); o.userData.build?.(1); return { o, spin, tick: (dt, t) => tick?.(o, dt, t) }; } });
const skillsText = (h) => [...h.skills, ...h.attributes].map((k) => (SKILLS[k] ?? ATTRIBUTES[k])?.label ?? word(k)).join(", ") || "No skills";
const some = (n, f) => Array.from({ length: n }, (_, i) => () => f(COLORS[i % 3]));

const POSES = ["Standing", "Walking", "Carrying", "Working", "Thinking", "Jumping"];
const MODELS = [
  ["robots", "Your crew", "Every robot you can recruit. Drag one to turn it.", POSES,
    CANDIDATES.map((c) => person(c.name, skillsText(c), () => M.robot(c)))],
  ["skills", "Skills and traits", "What each one adds to a robot's look. Drag one to turn it.", POSES, [
    person("No skills", "Empty hands", () => M.robot({ color: gray })),
    ...Object.keys(SKILLS).filter((k) => M.TOOL[k]).map((k) => person(SKILLS[k].label ?? word(k), "Skill", () => M.robot({ color: gray, skills: [k] }))),
    ...Object.keys(ATTRIBUTES).map((k) => person(ATTRIBUTES[k].label ?? word(k), "Trait", () => M.robot({ color: gray, attributes: [k] }))),
    person("All of them", "Every skill and trait at once", () => M.robot({ color: gray, skills: Object.keys(SKILLS), attributes: Object.keys(ATTRIBUTES) })),
  ]],
  ["people", "You and the lender", "Drag one to turn it.", POSES, [
    person("You", "The owner", M.owner), person("The lender", "10% of every contract", M.lender)]],
  ["machines", "Machines", "Every station, in each size and state. Drag one to turn it.", ["Empty", "Stocked", "Working", "Half worn", "Worn out"], [
    machine("Supply", "Red only, as in a run", () => M.MACHINE.SUPPLY("Supply", ["red"])),
    machine("Supply", "All three colors", () => M.MACHINE.SUPPLY("Supply", COLORS)),
    machine("Pack", "Holds 6", () => M.MACHINE.PACK("Pack", 6), { stock: some(6, M.widget), building: () => M.box("red") }),
    machine("Bigger pack table", "Holds 9", () => M.MACHINE.PACK("Pack", 9), { stock: some(9, M.widget), building: () => M.box("red") }),
    machine("Paint", "Wears 10% a job", () => M.MACHINE.PAINT("Paint", false), { paints: true }),
    machine("Sturdy paint machine", "Wears 5% a job", () => M.MACHINE.PAINT("Paint", true), { paints: true }),
    machine("Assembler", "Three boxes make a crate", () => M.MACHINE.ASSEMBLE(), { stock: some(3, M.box), building: M.crate }),
    machine("Bin", "Holds 5", () => M.MACHINE.BIN("Bin 1", 5), { stock: some(5, M.widget) }),
    machine("Bigger bin", "Holds 10", () => M.MACHINE.BIN("Bin 1", 10), { stock: some(10, M.widget) }),
    machine("Dock", "Where everything ships", () => M.MACHINE.DOCK("Dock")),
  ]],
  ["goods", "Goods and tools", "What moves around the floor. Drag one to turn it.", null, [
    ...COLORS.map((c) => still(`${word(c)} widget`, "Widget", () => M.widget(c))),
    ...COLORS.map((c) => still(`${word(c)} box`, "Three widgets, packed", () => M.box(c))),
    still("Box, being packed", "Fills in as it's packed", () => M.box("red"), { tick: (o, dt, t) => o.userData.build((t / 2.4) % 1) }),
    still("Crate", "One box of each color", M.crate),
    still("Crate, being assembled", "Fills in the same way", M.crate, { tick: (o, dt, t) => o.userData.build((t / 3) % 1) }),
    ...Object.keys(M.TOOL).filter((k) => SKILLS[k]).map((k) => still(`${SKILLS[k].label ?? word(k)} tool`, "Carried by robots with the skill", () => M.group(M.TOOL[k]()))),
  ]],
  ["props", "Desk and truck", "Drag one to turn it.", null, [
    still("Your desk", "Robots come here with questions", () => M.desk("Mike")),
    still("The truck", "Boxes hop in at the Dock", M.truck, { tick: (o, dt) => o.userData.wheels.forEach((w) => { w.rotation.z -= dt * 3; }) }),
  ]],
];

// One renderer draws every tile in turn and copies the picture out (browsers cap how many 3D
// canvases a page may have).
let r, scene, cam, envs, tiles = [];
const PX = 260;
function start3d() {
  if (r) return;
  r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.outputColorSpace = T.SRGBColorSpace;
  r.setPixelRatio(1);
  r.setSize(PX * 2, PX * 2, false);
  scene = new T.Scene();
  envs = { Day: M.envFor(r, false), Night: M.envFor(r, true) };
  const sun = scene.sun = new T.DirectionalLight("#fff4e0", 1.9);
  sun.position.set(-3, 6, 5);
  scene.sky = new T.HemisphereLight("#ffffff", "#8f86b8", 0.7);
  scene.add(sun, scene.sky);
  cam = new T.PerspectiveCamera(20, 1, 0.1, 80);
}
let light = "Day", state = null, last = 0, time = 0;
function drawTiles(now) {
  requestAnimationFrame(drawTiles);
  if (!tiles.length || document.hidden) { last = now; return; }
  if (globalThis.ctSlowDraw && now - last < globalThis.ctSlowDraw) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now; time += dt;
  scene.environment = envs[light];
  scene.sun.intensity = light === "Day" ? 1.9 : 0.8;
  scene.sky.intensity = light === "Day" ? 0.7 : 0.35;
  const stage = $("#stage").getBoundingClientRect();
  for (const tile of tiles) {
    const b = tile.canvas.getBoundingClientRect();
    if (b.bottom < stage.top || b.top > stage.bottom) continue;
    tile.model.tick(dt, time, state);
    if (!tile.held) tile.yaw += dt * (tile.model.spin ?? 0);
    tile.model.o.rotation.y = tile.yaw;
    scene.add(tile.model.o);
    const { c, d } = tile;
    cam.position.set(c.x, c.y + Math.sin(tile.pitch) * d, c.z + Math.cos(tile.pitch) * d);
    cam.lookAt(c);
    r.render(scene, cam);
    scene.remove(tile.model.o);
    const g = tile.canvas.getContext("2d");
    g.clearRect(0, 0, PX * 2, PX * 2);
    g.drawImage(r.domElement, 0, 0);
  }
}
function showModels([, , , states, list]) {
  start3d();
  const grid = document.createElement("div");
  grid.className = "g-grid";
  tiles = list.map((entry) => {
    const el = document.createElement("div");
    el.className = "g-tile";
    el.innerHTML = `<canvas width="${PX * 2}" height="${PX * 2}"></canvas>${states === POSES ? `<i class="ct-mark is-q">?</i>` : ""}<b>${entry.name}</b><span>${entry.note}</span>`;
    grid.append(el);
    const canvas = el.querySelector("canvas"), model = entry.make();
    model.tick(0.1, 0, "Carrying"); // the tallest it gets, so nothing leaves the frame
    const box = new T.Box3().setFromObject(model.o), size = box.getSize(new T.Vector3());
    const tile = { canvas, model, c: new T.Vector3(0, (box.min.y + box.max.y) / 2, 0), size: Math.max(size.y, Math.hypot(size.x, size.z)), yaw: -0.35, pitch: 0.32 };
    canvas.addEventListener("pointerdown", (e) => { tile.held = { x: e.clientX, y: e.clientY, yaw: tile.yaw, pitch: tile.pitch }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", (e) => { if (tile.held) { tile.yaw = tile.held.yaw + (e.clientX - tile.held.x) / 90; tile.pitch = Math.max(-0.1, Math.min(1.4, tile.held.pitch + (e.clientY - tile.held.y) / 140)); } });
    for (const k of ["pointerup", "pointercancel"]) canvas.addEventListener(k, () => { tile.held = null; });
    return tile;
  });
  // Things that come in the same size are shown at the same scale; goods and props each fill theirs.
  const biggest = Math.max(...tiles.map((t) => t.size));
  for (const t of tiles) t.d = ((states ? biggest : t.size) / 2 / Math.tan((cam.fov * Math.PI) / 360)) * 1.16;
  $("#stage").replaceChildren(grid);
}

// ---------- the screens ----------
const SIZES = { "1440 × 900": [1440, 900], "1280 × 720": [1280, 720], "1920 × 1080": [1920, 1080] };
let size = "1440 × 900", frame = null;
function showCase([id]) {
  frame = document.createElement("iframe");
  frame.className = "g-frame";
  frame.title = "The game";
  frame.src = `index.html?case=${id}`;
  $("#stage").replaceChildren(frame);
  fit();
}
function fit() {
  if (!frame) return;
  const [w, h] = SIZES[size], s = $("#stage").getBoundingClientRect(), k = Math.min(1, s.width / w, s.height / h);
  Object.assign(frame.style, { width: `${w}px`, height: `${h}px`, transform: `scale(${k}) translate(-50%, -50%)` });
}
addEventListener("resize", fit);

// ---------- the page ----------
/** A row of buttons where one is on. */
function choices(el, list, on, pick) {
  el.hidden = !list;
  el.innerHTML = (list ?? []).map((x) => `<button type="button" class="${x === on ? "is-on" : ""}">${x}</button>`).join("");
  el.querySelectorAll("button").forEach((b, i) => b.addEventListener("click", () => { pick(list[i]); choices(el, list, list[i], pick); }));
}
const setLight = (v) => { light = v; document.body.classList.toggle("night", v === "Night"); };
const PAGES = new Map([
  ...MODELS.map((m) => [m[0], { name: m[1], note: m[2], model: m }]),
  ...GROUPS.flatMap(([, list]) => list.map((c) => [c[0], { name: c[1], note: c[2], case: c }])),
]);
$("#list").innerHTML = [["3D models", MODELS.map((m) => [m[0], m[1]])], ...GROUPS].map(([group, list]) =>
  `<div class="g-group">${group}</div>${list.map(([id, name]) => `<button type="button" class="g-item" data-page="${id}">${name}</button>`).join("")}`).join("");

function open(id) {
  const page = PAGES.get(id) ?? PAGES.get("robots");
  tiles = []; frame = null;
  $("#name").textContent = page.name;
  $("#note").textContent = page.note;
  document.querySelectorAll(".g-item").forEach((b) => b.classList.toggle("is-on", PAGES.get(b.dataset.page) === page));
  $("#replay").hidden = $("#alone").hidden = !page.case;
  if (page.case) {
    setLight("Day");
    $("#states").hidden = $("#light").hidden = true;
    choices($("#sizes"), Object.keys(SIZES), size, (v) => { size = v; fit(); });
    $("#alone").href = `index.html?case=${page.case[0]}`;
    showCase(page.case);
  } else {
    $("#sizes").hidden = true;
    state = page.model[3]?.[0] ?? null;
    choices($("#states"), page.model[3], state, (v) => { state = v; $(".g-grid").dataset.state = v; });
    choices($("#light"), ["Day", "Night"], light, setLight);
    showModels(page.model);
  }
}
$("#list").addEventListener("click", (e) => { const b = e.target.closest("[data-page]"); if (b) location.hash = b.dataset.page; });
$("#replay").addEventListener("click", () => open(location.hash.slice(1)));
addEventListener("hashchange", () => open(location.hash.slice(1)));
// The signs are painted with the game's font.
await document.fonts.load('400 40px "Bowlby One"').catch(() => {});
open(location.hash.slice(1));
requestAnimationFrame(drawTiles);
window.gallery = { pages: [...PAGES.keys()], get tiles() { return tiles.length; } };
