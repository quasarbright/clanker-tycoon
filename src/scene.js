// The 3D view main.js draws on: the canvas, the camera's shots, and where things on the floor are on
// the screen. main.js keeps the floor's buttons and tags as ordinary elements on top of the canvas,
// so clicking, dragging, tooltips and tests work on elements, and this says where to put them.
import * as T from "three";
import { World, X, Z, GX, GY } from "./world.js";
import { Factory } from "./factory.js";
import { SLOTS } from "./floor.js";
import { DESK, STATIONS } from "./sim.js";

const canvas = document.querySelector("#world");
let world;
try { world = new World(canvas); } catch (e) {
  // No WebGL: say so in place of the menu, instead of a blank page.
  document.querySelector("#startScreen")?.classList.add("is-hidden");
  document.querySelector("#no3d").hidden = false;
  throw e;
}
const factory = new Factory(world);
world.onNight = (n) => factory.setNight(n);
const P = (x, y, z) => world.toPx(new T.Vector3(x, y, z));

/** The room a panel leaves the floor: between the bar at the top, whatever is docked at the bottom,
 *  and the crew panel when it's up. */
let held = null;
function stage() {
  if (held) return held;
  const side = document.querySelector(".ct-side"), dock = document.querySelector(".ct-dock");
  const s = side?.getBoundingClientRect(), d = dock?.getBoundingClientRect();
  const w = (s?.width ? s.left : world.w) - 36, bottom = d?.height ? d.top : world.h - 14;
  return { x: 18, y: 84, w, h: Math.max(200, bottom - 84 - 12) };
}
const FULL = () => factory.box();
const SHOTS = {
  floor: () => world.look(FULL(), stage, { pitch: 0.86 }),
  plan: () => world.look([[-6.8, 0, -4.4], [6.8, 1, 4.4]], stage, { pitch: 1.12 }),
  menu: () => world.look([[-6.9, 0, -4.4], [6.7, 2.2, 4.4]], () => ({ x: world.w * 0.4, y: 30, w: world.w * 0.58, h: world.h - 60 }), { pitch: 0.56, yaw: -0.42 }),
  load: () => world.look(FULL(), () => ({ x: 40, y: 60, w: world.w - 80, h: world.h - 120 }), { yaw: 0.3 }),
  license: () => world.look([[-3.6, 0.9, -4.4], [3.6, 2.7, -4]], () => ({ x: world.w * 0.06, y: 12, w: world.w * 0.88, h: world.h * 0.25 }), { pitch: 0.3 }),
};
let shot = null;

/** The smallest screen rectangle around a box in the world: { x, y, w, h } in px. */
function rectOf(x0, x1, y0, y1, z0, z1) {
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
    const p = P(x, y, z);
    a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.y); d = Math.max(d, p.y);
  }
  return { x: a, y: c, w: b - a, h: d - c };
}

export const scene = {
  factory, world,
  /** Aim the camera ("floor", "plan", "menu", "load", "license"). It glides there unless `now`. */
  aim(name, now = false) {
    shot = name;
    SHOTS[name]();
    if (now) world.settle();
  },
  get shot() { return shot; },
  /** Keep the floor where it is on the screen while a machine is dragged straight on it. */
  hold(on) { held = null; if (on) held = stage(); },
  show(game, level, { name, owner } = {}) { factory.load(game, level); factory.setName(name, owner); },
  /** Paint every sign again (the display font has just loaded). */
  repaint() {
    const f = factory, name = f.signText, plate = f.plateText;
    f.signText = f.plateText = null;
    f.setName(name, plate);
    for (const [k, m] of Object.entries(f.mach)) { f.removeMachine(k); f.addMachine(k).position.copy(m.position); }
  },
  night(on) { if (world.night !== on) world.setNight(on); },
  /** `real` is the time since the last frame, uncapped: a camera glide takes a second however slow the
   *  frames are, instead of leaving the floor behind the crew panel for several. */
  frame(dt, running, real = dt) { factory.draw(dt, running); world.frame(dt, real); },
  /** Screen rectangles: a machine, someone on the floor, your desk, a slot, an item. */
  machine(key) {
    const m = factory.mach[key];
    if (!m) return null;
    const { x, y, z } = m.position;
    return { ...rectOf(x - 0.94, x + 0.94, y, y + 1.2, z - 0.56, z + 0.6), top: P(x, y + 2.02, z - 0.6).y, z };
  },
  station: (key) => ({ ...rectOf(X(STATIONS[key].x) - 0.94, X(STATIONS[key].x) + 0.94, 0, 1.2, Z(STATIONS[key].y) - 0.56, Z(STATIONS[key].y) + 0.6) }),
  person(id) {
    const b = factory.bots.get(id);
    return b && { ...rectOf(b.x - 0.42, b.x + 0.42, b.g.position.y, b.g.position.y + 1.3, b.z, b.z), z: b.z, x3: b.x };
  },
  desk: () => rectOf(X(DESK.x) - 1.15, X(DESK.x) + 1.15, 0, 0.75, Z(60) - 0.45, Z(60) + 0.45),
  slot: (i) => rectOf(X(SLOTS[i].x) - 1.08, X(SLOTS[i].x) + 1.08, 0, 0, Z(SLOTS[i].y) - 0.76, Z(SLOTS[i].y) + 0.76),
  /** A machine standing in slot `i`, sign and all. */
  tile(i) {
    const x = X(SLOTS[i].x), z = Z(SLOTS[i].y);
    return rectOf(x - 0.94, x + 0.94, 0, 1.95, z - 0.56, z + 0.6);
  },
  item(id) {
    const o = factory.items.get(id)?.o;
    if (!o) return null;
    const p = P(o.position.x, o.position.y + 0.12, o.position.z), q = P(o.position.x + 0.22, o.position.y + 0.12, o.position.z);
    return { x: p.x, y: p.y, r: Math.max(8, q.x - p.x) };
  },
  /** A floor position (sim units), `up` above the ground, on the screen. */
  at: (gx, gy, up = 0) => P(X(gx), up, Z(gy)),
  /** The floor position (sim units) under a point on the screen. */
  floorAt(px, py) {
    const v = world.onPlane(px, py);
    return v ? { x: GX(v.x), y: GY(v.z) } : { x: -99, y: -99 };
  },
  /** While a machine is dragged: which one, where (sim units), and where the others would go. */
  drag(key, x, y, preview = null) {
    factory.held = key;
    factory.preview = preview;
    const m = key && factory.mach[key];
    if (m) m.position.set(X(x), 0.45, Z(y));
  },
  /** Light up slot `i` ("target", "back", "refused"), or none. */
  slotGlow(marks) {
    factory.slotMarks.children.forEach((g, i) => {
      const m = g.userData.glow.material, k = marks?.[i];
      m.opacity = !k ? 0 : k === "back" ? 0.28 : 0.55;
      m.color.set(k === "refused" ? "#ff5a4d" : "#ffc62e");
    });
  },
};
addEventListener("resize", () => world.resize());
