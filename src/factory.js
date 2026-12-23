import * as T from "three";
import * as M from "./models.js";
import { X, Z, ease, clamp, calm } from "./world.js";
import { STATIONS, DESK, kindOf, capOf, boxProgress } from "./sim.js";
import { SLOTS } from "./floor.js";
const { mat, rbox, cyl, sph, group, at, C } = M;

// ---------- the room ----------
export const FW = 13.4,
  FD = 8.7;
const HIT = new T.MeshBasicMaterial({ visible: false });
function floorTex(blue) {
  return M.canvasTex(1608, 1044, (g, w, h) => {
    const u = 120;
    g.fillStyle = blue ? "#17509b" : "#aca8a0";
    g.fillRect(0, 0, w, h);
    if (blue) {
      g.strokeStyle = "#ffffff2b";
      for (let i = 0; i <= w / 60; i++) {
        g.lineWidth = i % 2 ? 1.5 : 3;
        g.beginPath();
        g.moveTo(i * 60 + 24, 0);
        g.lineTo(i * 60 + 24, h);
        g.stroke();
      }
      for (let i = 0; i <= h / 60; i++) {
        g.lineWidth = i % 2 ? 1.5 : 3;
        g.beginPath();
        g.moveTo(0, i * 60 + 12);
        g.lineTo(w, i * 60 + 12);
        g.stroke();
      }
      g.strokeStyle = "#ffffffcc";
      g.lineWidth = 7;
      g.strokeRect(20, 20, w - 40, h - 40);
      return;
    }
    // poured concrete: big slabs with saw-cut joints, worn and a little stained
    let q = 7;
    const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647,
      P = 268;
    for (let y = 0; y * P < h; y++)
      for (let x = 0; x * P < w; x++) {
        const v = Math.round((rnd() - 0.5) * 9);
        g.fillStyle = `rgb(${172 + v},${168 + v},${160 + v})`;
        g.fillRect(x * P, y * P, P, P);
      }
    for (let i = 0; i < 9; i++) {
      const x = rnd() * w,
        y = rnd() * h,
        R = 60 + rnd() * 150,
        a = g.createRadialGradient(x, y, 0, x, y, R);
      a.addColorStop(0, i % 3 ? "#ffffff26" : "#4b433924");
      a.addColorStop(1, "#ffffff00");
      g.fillStyle = a;
      g.fillRect(x - R, y - R, 2 * R, 2 * R);
    }
    for (let i = 0; i < 5200; i++) {
      g.fillStyle = rnd() < 0.5 ? "#00000012" : "#ffffff1c";
      const z = 1 + rnd() * 3;
      g.fillRect(rnd() * w, rnd() * h, z, z);
    }
    g.lineWidth = 4;
    for (const [c, o] of [
      ["#7d7972", 0],
      ["#c9c5bc", 4],
    ]) {
      g.strokeStyle = c;
      for (let x = P; x < w; x += P) {
        g.beginPath();
        g.moveTo(x + o, 0);
        g.lineTo(x + o, h);
        g.stroke();
      }
      for (let y = P; y < h; y += P) {
        g.beginPath();
        g.moveTo(0, y + o);
        g.lineTo(w, y + o);
        g.stroke();
      }
    }
    // the painted work area, scuffed where everyone walks
    g.strokeStyle = "#e9b52f";
    g.lineWidth = 12;
    g.beginPath();
    g.moveTo(w, 62);
    g.lineTo(330, 62);
    g.lineTo(330, h - 62);
    g.lineTo(w, h - 62);
    g.stroke();
    g.globalAlpha = 0.5;
    for (let i = 0; i < 90; i++) {
      const e = rnd() < 0.5;
      g.fillStyle = "#aca8a0";
      g.fillRect(
        e ? 324 : 330 + rnd() * 1200,
        e ? 62 + rnd() * (h - 124) : rnd() < 0.5 ? 56 : h - 68,
        e ? 12 : 4 + rnd() * 16,
        e ? 3 + rnd() * 14 : 12,
      );
    }
    g.globalAlpha = 1;
    // hazard tape along the loading side
    g.save();
    g.beginPath();
    g.rect(w - 34, 0, 34, h);
    g.clip();
    g.fillStyle = "#ffc62e";
    g.fillRect(w - 34, 0, 34, h);
    g.fillStyle = "#2a2d33";
    for (let y = -40; y < h + 40; y += 56) {
      g.beginPath();
      g.moveTo(w - 34, y);
      g.lineTo(w, y - 34);
      g.lineTo(w, y - 6);
      g.lineTo(w - 34, y + 28);
      g.fill();
    }
    g.restore();
  });
}
/** Brick, with the bottom part painted, the way factories do it. `paint` is how far up the paint goes. */
function brickTex(w, h, unit, paint) {
  return M.canvasTex(w, h, (g) => {
    let q = 3;
    const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647,
      bh = unit,
      bw = unit * 2.5;
    g.fillStyle = "#b5a08d";
    g.fillRect(0, 0, w, h);
    for (let y = 0, n = 0; y < h; y += bh, n++)
      for (let x = n % 2 ? -bw / 2 : 0; x < w; x += bw) {
        const v = (rnd() - 0.5) * 26,
          low = y + 2 > h * (1 - paint);
        g.fillStyle = low ? `rgb(${46 + v * 0.35},${112 + v * 0.35},${112 + v * 0.35})` : `rgb(${168 + v},${98 + v * 0.8},${76 + v * 0.7})`;
        g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      }
    if (paint) {
      g.fillStyle = "#1f5f60";
      g.globalAlpha = 0.35;
      g.fillRect(0, h * (1 - paint), w, h * paint);
      g.globalAlpha = 1;
      g.fillStyle = "#e9b52f";
      g.fillRect(0, h * (1 - paint) - 5, w, 9);
    }
  });
}
let FLOOR_DAY, FLOOR_BLUE, BRICK, BRICK_LOW;

/**
 * The 3D floor: draws whatever game it's given and never changes it. main.js owns the sim and tells
 * the factory what's on (load), what happened (event) and where a dragged machine is (held, preview).
 */
/**
 * How a robot (or you) is standing this frame. `b` is { g, x, z, yaw, walk, jump, blink, mark }:
 * the model, where it is, and what its animation remembers. `v` is how fast it's going; `work` is
 * using a machine, `up` is holding something over its head. The gallery poses its models with this.
 */
export function poseBot(b, { dt, t, v = 0, moving = false, work = false, up = false }) {
  const u = b.g.userData,
    fast = u.wheels.length > 0,
    L = Math.min(1, dt * 9);
  b.walk += v * dt;
  if (moving) u.wheels.forEach((q) => (q.rotation.x += v * dt * 6));
  const st = fast ? 0 : Math.sin(b.walk * 9);
  b.jump = Math.max(0, b.jump - dt * 2.2);
  const hop = Math.abs(Math.sin(b.jump * Math.PI * 2)) * 0.28 * Math.min(1, b.jump * 2);
  b.g.position.set(b.x, hop + (moving && !fast ? Math.abs(st) * 0.05 : 0), b.z);
  b.g.rotation.y = b.yaw;
  u.body.rotation.z = moving ? st * 0.075 : 0;
  u.body.rotation.x = moving && fast ? 0.09 : 0;
  u.feet.forEach((f, i) => (f.position.z = 0.03 + (moving ? Math.sin(b.walk * 9 + i * Math.PI) * 0.13 : 0)));
  u.body.scale.y = 1 + (work ? Math.sin(t * 16) * 0.025 : Math.sin(t * 2.4) * 0.012);
  u.head.rotation.x = -0.2 + (work ? 0.12 + Math.sin(t * 16) * 0.05 : 0);
  u.head.rotation.z = b.mark === "?" ? 0.16 + Math.sin(t * 3) * 0.04 : 0;
  b.blink -= dt;
  if (b.blink < 0) b.blink = 2.5 + Math.random() * 4;
  u.eyes.scale.y = b.blink < 0.12 ? 0.12 : 1;
  u.hands.forEach((h, i) => {
    const e = i ? 1 : -1,
      tx = e * (up ? 0.33 : 0.42),
      ty = up ? 1.25 : 0.28 + (moving ? Math.sin(b.walk * 9 + i * Math.PI) * 0.05 : 0) + (work ? Math.sin(t * 16 + i * 2) * 0.09 : 0),
      tz = up ? 0.06 : 0.14 + (work ? 0.16 : 0);
    h.position.x += (tx - h.position.x) * L * 1.6;
    h.position.y += (ty - h.position.y) * L * 1.6;
    h.position.z += (tz - h.position.z) * L * 1.6;
  });
  M.poseArms(u);
}

export class Factory {
  constructor(world) {
    this.w = world;
    this.root = new T.Group();
    world.scene.add(this.root);
    this.mach = {}; // station key -> its model
    this.items = new Map(); // item id -> { o, ... }
    this.bots = new Map(); // worker id -> { g, x, z, ... }
    this.slotOf = new Map(); // station key -> item id -> which slot it sits in
    this.paths = new WeakMap(); // a walk -> the bent path it's drawn along
    this.flying = []; // on the way into the truck
    this.pile = []; // in the truck
    this.poke = {};
    this.hidePeople = false; // the floor plan shows machines only
    this.hover = null; // a station key to outline
    this.sel = null; // a worker id with the ring under them
    this.held = null; // a machine being dragged
    this.preview = null; // station key -> where it would go if you dropped now
    this.room("", "");
  }
  room() {
    FLOOR_DAY ??= floorTex(false);
    FLOOR_BLUE ??= floorTex(true);
    const r = (this.shell = new T.Group());
    this.root.add(r);
    this.floorM = new T.MeshStandardMaterial({ map: FLOOR_DAY, roughness: 0.75 });
    const top = new T.Mesh(new T.PlaneGeometry(FW, FD), this.floorM);
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.002;
    top.receiveShadow = true;
    this.top = top;
    r.add(top, rbox(FW + 0.1, 0.36, FD + 0.1, mat("#8b8983", 0.8), 0, -0.185, 0, 0.05));
    // a brick back wall with steel columns and tall factory windows, and a low brick wall on the left
    const z = -FD / 2 - 0.1,
      steel = mat("#3f5a5c", 0.5, 0.25),
      stone = mat("#cfc6b4", 0.8),
      brick = mat("#a5614b", 0.9);
    BRICK ??= brickTex(2048, 420, 21, 0.36);
    BRICK_LOW ??= brickTex(1024, 128, 18, 0);
    const skin = (w, h, tex, x, y, zz, ry = 0) => {
      const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
      p.position.set(x, y, zz);
      p.rotation.y = ry;
      p.receiveShadow = true;
      return p;
    };
    this.walls = group(
      rbox(FW + 0.3, 2.85, 0.2, brick, 0, 1.24, z, 0.02),
      skin(FW + 0.28, 2.7, BRICK, 0, 1.32, z + 0.106),
      rbox(FW + 0.5, 0.15, 0.36, stone, 0, 2.7, z, 0.04),
      rbox(0.2, 1.0, FD + 0.1, brick, -FW / 2 - 0.1, 0.33, 0, 0.02),
      skin(FD, 0.8, BRICK_LOW, -FW / 2 + 0.006, 0.42, 0, Math.PI / 2),
      rbox(0.32, 0.12, FD + 0.24, stone, -FW / 2 - 0.1, 0.86, 0, 0.04),
    );
    this.glassM = new T.MeshStandardMaterial({ color: "#bfe0ea", emissive: "#cdeef8", emissiveIntensity: 0.4, roughness: 0.2 });
    for (const x of [-4.55, 4.55]) {
      const W = 2.9,
        H = 1.12,
        y = 1.86,
        zz = z + 0.13;
      this.walls.add(
        M.mesh(M.rboxGeo(W, H, 0.04, 0.01), this.glassM, x, y, zz),
        rbox(W + 0.2, 0.1, 0.24, stone, x, y - H / 2 - 0.06, zz + 0.05, 0.02),
      );
      for (let i = 0; i <= 6; i++) this.walls.add(rbox(i % 3 ? 0.035 : 0.075, H, 0.07, steel, x + (i / 6 - 0.5) * W, y, zz + 0.02, 0.01));
      for (let i = 0; i <= 3; i++) this.walls.add(rbox(W + 0.06, i % 3 ? 0.035 : 0.075, 0.07, steel, x, y + (i / 3 - 0.5) * H, zz + 0.02, 0.01));
    }
    for (const x of [-6.55, -2.62, 2.62, 6.55])
      this.walls.add(
        rbox(0.09, 2.62, 0.2, steel, x, 1.31, z + 0.2, 0.01),
        rbox(0.24, 2.62, 0.05, steel, x, 1.31, z + 0.3, 0.01),
        rbox(0.36, 0.08, 0.34, steel, x, 0.04, z + 0.27, 0.01),
      );
    // a fuse box with its conduit, and a fire extinguisher
    this.walls.add(
      rbox(0.4, 0.52, 0.14, "#8d949c", -2.0, 0.72, z + 0.18, 0.03),
      rbox(0.05, 0.12, 0.05, C.red, -1.88, 0.72, z + 0.27, 0.015),
      cyl(0.03, 0.03, 1.6, mat(C.steel, 0.35, 0.45), -2.0, 1.8, z + 0.16, 10),
      cyl(0.085, 0.085, 0.36, mat(C.red, 0.3), 2.1, 0.62, z + 0.23),
      sph(0.085, mat(C.red, 0.3), 2.1, 0.8, z + 0.23),
      rbox(0.14, 0.05, 0.08, C.dark, 2.1, 0.92, z + 0.23, 0.015),
    );
    r.add(this.walls);
    // hanging lamps: they only matter at night
    this.lamps = [-3.4, 0.2, 3.8].map((x) => {
      const l = new T.PointLight("#f6f1ec", 0, 11, 1.6);
      l.position.set(x, 3.1, 0.2);
      r.add(l);
      return l;
    });
    // the alley: a road that runs past the loading side, front to back, so a line can stand right next to another
    const rx = FW / 2 + 1.12;
    r.add(rbox(2.05, 0.06, 64, mat("#555960", 0.95), rx, -0.32, 0, 0.02));
    for (const e of [-0.92, 0.92]) r.add(rbox(0.06, 0.02, 64, mat("#d9d6cc", 0.9), rx + e, -0.285, 0, 0.005));
    for (const zz of [Z(37) - 1.25, Z(37) + 1.25])
      r.add(cyl(0.09, 0.09, 0.5, mat(C.yellow, 0.4), FW / 2 - 0.16, 0.25, zz), cyl(0.093, 0.093, 0.1, mat("#2a2d33", 0.5), FW / 2 - 0.16, 0.32, zz));
    this.truck = M.truck();
    this.truck.rotation.y = -Math.PI / 2;
    this.truckHome = Z(37) - 0.2;
    this.truck.position.set(rx, -0.28, this.truckHome);
    r.add(this.truck);
    this.truckT = null;
    this.desk = M.desk("Your desk");
    this.plateText = "Your desk";
    this.desk.position.set(X(DESK.x), 0, Z(60));
    r.add(this.desk);
    this.slotMarks = new T.Group();
    r.add(this.slotMarks);
    this.slotMarks.visible = false;
    const dash = new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75 });
    SLOTS.forEach((s, i) => {
      const g = new T.Group();
      g.position.set(X(s.x), 0.012, Z(s.y));
      const W = 2.16,
        D = 1.52,
        n = 9,
        m = 6;
      for (let k = 0; k < n; k++)
        for (const e of [-1, 1]) {
          const q = new T.Mesh(new T.PlaneGeometry(0.15, 0.035), dash);
          q.rotation.x = -Math.PI / 2;
          q.position.set(((k + 0.5) / n - 0.5) * W, 0, (e * D) / 2);
          g.add(q);
        }
      for (let k = 0; k < m; k++)
        for (const e of [-1, 1]) {
          const q = new T.Mesh(new T.PlaneGeometry(0.035, 0.15), dash);
          q.rotation.x = -Math.PI / 2;
          q.position.set((e * W) / 2, 0, ((k + 0.5) / m - 0.5) * D);
          g.add(q);
        }
      const glow = new T.Mesh(new T.PlaneGeometry(W, D), new T.MeshBasicMaterial({ color: "#ffc62e", transparent: true, opacity: 0 }));
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = -0.003;
      g.add(glow);
      g.userData.glow = glow;
      this.slotMarks.add(g);
    });
    this.ring = new T.Mesh(new T.RingGeometry(0.5, 0.6, 40), new T.MeshBasicMaterial({ color: "#ffc62e", transparent: true, opacity: 0.95 }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.02;
    this.ring.visible = false;
    r.add(this.ring);
    this.setNight(this.w.night);
    this.setName("");
  }
  setNight(n) {
    this.glassM.emissive.set(n ? "#5c7488" : "#cdeef8");
    this.glassM.color.set(n ? "#2b343c" : "#bfe0ea");
    this.glassM.emissiveIntensity = n ? 0.6 : 0.4;
    this.lamps.forEach((l) => (l.intensity = n ? 11 : 0));
  }
  /** The business's name on the wall and yours on the desk. */
  setName(name, owner = "") {
    const text = name || "Your business";
    if (this.signText !== text) {
      this.signText = text;
      if (this.wallSign) this.walls.remove(this.wallSign);
      this.wallSign = M.sign(text, 4.3, 0.74, "#2a2d33", C.yellow);
      this.wallSign.position.set(0, 1.9, -FD / 2 + 0.1);
      this.walls.add(this.wallSign);
    }
    const plate = owner || "Your desk";
    if (this.plateText !== plate) {
      this.plateText = plate;
      const at = this.desk.position;
      this.shell.remove(this.desk);
      this.desk = M.desk(plate);
      this.desk.position.copy(at);
      this.shell.add(this.desk);
    }
  }

  // ---------- the game on it ----------
  /** Show this game. Machines that were already here glide from where they stood. */
  load(game, level) {
    const was = this.level && Object.fromEntries(Object.entries(this.mach).map(([k, m]) => [k, m.position.clone()]));
    const glide = was && this.level.id === level.id && !!level.positions;
    this.level = level;
    this.s = game;
    for (const m of Object.values(this.mach)) this.root.remove(m);
    for (const b of this.bots.values()) this.root.remove(b.g);
    for (const i of this.items.values()) this.root.remove(i.o);
    for (const f of this.flying) this.root.remove(f.o);
    for (const o of this.pile) this.truck.remove(o);
    this.items.clear();
    this.bots.clear();
    this.flying = [];
    this.pile = [];
    this.slotOf.clear();
    this.truck.position.z = this.truckHome;
    this.truckT = null;
    this.leave = 0;
    this.held = this.preview = this.hover = null;
    this.mach = {};
    this.fresh = true;
    for (const k of level.stations) {
      const m = this.addMachine(k);
      if (glide && was[k]) m.position.set(was[k].x, 0, was[k].z);
    }
  }
  addMachine(k, st = STATIONS[k]) {
    const m = M.machine(k, this.level);
    m.position.set(X(st.x), 0, Z(st.y));
    this.mach[k] = m;
    this.root.add(m);
    return m;
  }
  removeMachine(k) {
    if (this.mach[k]) this.root.remove(this.mach[k]);
    delete this.mach[k];
  }

  // Walkers go round machines instead of through them. The sim walks in straight lines, so only the
  // drawn path bends: same start, same finish, same time.
  rects(pad) {
    const out = Object.keys(this.mach).map((k) => {
      const s = STATIONS[k];
      return [s.x - 8 - pad, s.y - 5.5 - pad, s.x + 8 + pad, s.y + 5.5 + pad];
    });
    out.push([DESK.x - 9.5 - pad, 57 - pad, DESK.x + 9.5 + pad, 63 + pad]);
    return out;
  }
  route(a, b) {
    const R = this.rects(2.7),
      hit = (p, q) =>
        R.some(([x0, y0, x1, y1]) => {
          let t0 = 0,
            t1 = 1;
          const dx = q.x - p.x,
            dy = q.y - p.y;
          for (const [d, lo, hi, o] of [
            [dx, x0, x1, p.x],
            [dy, y0, y1, p.y],
          ]) {
            if (Math.abs(d) < 1e-9) {
              if (o <= lo || o >= hi) return false;
            } else {
              let u = (lo - o) / d,
                v = (hi - o) / d;
              if (u > v) [u, v] = [v, u];
              t0 = Math.max(t0, u);
              t1 = Math.min(t1, v);
              if (t0 >= t1) return false;
            }
          }
          return t1 - t0 > 1e-3;
        });
    if (!hit(a, b)) return [a, b];
    const N = [a, b];
    for (const [x0, y0, x1, y1] of this.rects(3.1))
      for (const [x, y] of [
        [x0, y0],
        [x1, y0],
        [x0, y1],
        [x1, y1],
      ])
        if (x > 2 && x < 99 && y > 0.5 && y < 63.5 && !R.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3])) N.push({ x, y });
    const D = N.map(() => 1e9),
      P = [],
      done = new Set();
    D[0] = 0;
    for (;;) {
      let i = -1;
      D.forEach((d, k) => {
        if (!done.has(k) && (i < 0 || d < D[i])) i = k;
      });
      if (i < 0 || D[i] > 1e8) return [a, b];
      if (i === 1) break;
      done.add(i);
      N.forEach((n, k) => {
        if (done.has(k)) return;
        const d = D[i] + Math.hypot(n.x - N[i].x, n.y - N[i].y);
        if (d < D[k] && !hit(N[i], n)) {
          D[k] = d;
          P[k] = i;
        }
      });
    }
    const out = [];
    for (let i = 1; i != null; i = P[i]) out.unshift(N[i]);
    return out;
  }
  spot(w) {
    const act = w.act;
    if (!act?.to) return this.outside(w);
    if (!this.paths.has(act)) this.paths.set(act, this.route(act.from, act.to));
    const p = this.paths.get(act),
      seg = p.slice(1).map((q, i) => Math.hypot(q.x - p[i].x, q.y - p[i].y)),
      tot = seg.reduce((a, b) => a + b, 0) || 1;
    let d = clamp((this.s.t - act.start) / (act.until - act.start), 0, 1) * tot;
    for (let i = 0; i < seg.length; i++) {
      if (d <= seg[i] || i === seg.length - 1) {
        const k = seg[i] ? Math.min(1, d / seg[i]) : 1;
        return { x: p[i].x + (p[i + 1].x - p[i].x) * k, y: p[i].y + (p[i + 1].y - p[i].y) * k };
      }
      d -= seg[i];
    }
  }

  /** Steering by hand can take you over a machine; you're drawn at its edge instead of inside it. */
  outside({ x, y }) {
    for (const [x0, y0, x1, y1] of this.rects(2.6))
      if (x > x0 && x < x1 && y > y0 && y < y1) {
        const d = [x - x0, x1 - x, y - y0, y1 - y],
          m = Math.min(...d);
        return m === d[0] ? { x: x0, y } : m === d[1] ? { x: x1, y } : m === d[2] ? { x, y: y0 } : { x, y: y1 };
      }
    return { x, y };
  }

  bot(w) {
    let b = this.bots.get(w.id);
    const look = w.isPlayer ? "you" : JSON.stringify([w.hire.skills, w.hire.attributes, w.hire.color]);
    if (b && b.look !== look) {
      this.root.remove(b.g);
      const n = this.make(w, look);
      n.x = b.x;
      n.z = b.z;
      n.yaw = b.yaw;
      b = n;
    }
    if (!b) b = this.make(w, look);
    this.bots.set(w.id, b);
    return b;
  }
  make(w, look) {
    const g = w.isPlayer ? M.owner() : M.robot(w.hire);
    this.root.add(g);
    const p = this.spot(w);
    return { g, look, x: X(p.x), z: Z(p.y), yaw: 0, walk: 0, blink: 2 + Math.random() * 4, jump: 0 };
  }

  event(ev) {
    if (ev.type === "pickUp" && this.mach[ev.station]) this.poke[ev.station] = true;
    if (ev.type === "ship") {
      this.poke.DOCK = true;
      const b = this.bots.get(ev.worker);
      if (b?.held) {
        const it = this.items.get(b.held);
        this.items.delete(b.held);
        if (it) this.flying.push({ o: it.o, from: it.o.position.clone(), k: 0, n: this.pile.length + this.flying.length });
      }
      const line = this.s.order.find((l) => l.color === (ev.item === "crate" ? "crate" : ev.colors[0]));
      if (ev.matched && line && line.done === line.count) this.leave = 1.4;
      else if (this.pile.length + this.flying.length >= 24) this.leave = 1.2;
    }
  }
  /** One frame. `running`: the shift is on and not paused, so work animates. */
  draw(dt, running = true) {
    this.running = running;
    if (!this.s) return;
    const s = this.s,
      t = (this.t = (this.t ?? 0) + dt),
      people = [s.player, ...s.workers].filter(() => !this.hidePeople),
      seen = new Set(),
      L = Math.min(1, dt * 9);
    // machines glide to where the layout has them, unless you're holding one
    for (const [k, m] of Object.entries(this.mach)) {
      const st = STATIONS[k];
      if (this.held !== k) {
        const h = this.preview?.[k] ?? st,
          dx = X(h.x) - m.position.x,
          dz = Z(h.y) - m.position.z;
        m.position.x += dx * L;
        m.position.z += dz * L;
        m.position.y += ((Math.hypot(dx, dz) > 0.1 ? 0.35 : 0) - m.position.y) * L;
      }
      const items = s.stations[k] ?? [],
        map = this.slotOf.get(k) ?? this.slotOf.set(k, new Map()).get(k);
      for (const id of map.keys()) if (!items.some((i) => i.id === id)) map.delete(id);
      let busy = null;
      for (const it of items) {
        if (!map.has(it.id)) {
          const used = new Set(map.values());
          let i = 0;
          while (used.has(i)) i++;
          map.set(it.id, i);
        }
        if (it.building) busy = map.get(it.id);
      }
      const painter = people.find((w) => w.station === k && w.act?.kind === "paint");
      m.tick({
        dt,
        t,
        wear: s.wear[k],
        busy: busy == null ? null : Math.min(busy, m.slots.length - 1),
        work: painter?.act.a.color,
        poke: this.poke[k],
      });
      this.poke[k] = false;
      for (const it of items) {
        seen.add(it.id);
        const i = map.get(it.id),
          sl = m.slots[Math.min(i, m.slots.length - 1)],
          sc = kindOf(k) === "PACK" && m.slots.length > 6 ? 0.8 : (m.scale5 ?? 1);
        this.item(it, k, m.position.x + sl.x, m.position.y + sl.y + (it.building ? 0.004 : 0), m.position.z + sl.z, sc, dt);
        if (it.building) this.items.get(it.id).o.userData.build(boxProgress(s, it));
        else if (it.kind !== "widget") this.items.get(it.id).o.userData.build(1);
      }
    }
    // people
    const spots = people.map((w) => {
      const b = this.bot(w),
        p = this.spot(w);
      return { w, b, x: X(p.x), z: Z(p.y) };
    });
    for (let n = 0; n < 2; n++)
      for (let i = 0; i < spots.length; i++)
        for (let j = i + 1; j < spots.length; j++) {
          const a = spots[i],
            c = spots[j];
          let dx = c.x - a.x,
            dz = c.z - a.z,
            d = Math.hypot(dx, dz);
          if (d < 0.92) {
            if (d < 0.02) {
              dx = 1;
              dz = 0;
              d = 1;
            }
            const u = (0.92 - Math.hypot(c.x - a.x, c.z - a.z)) / 2;
            a.x -= (dx / d) * u;
            c.x += (dx / d) * u;
            a.z -= (dz / d) * u * 0.4;
            c.z += (dz / d) * u * 0.4;
          }
        }
    const alive = new Set();
    for (const { w, b, x, z } of spots) {
      alive.add(w.id);
      const far = Math.hypot(x - b.x, z - b.z) > 2.5,
        k = far ? 1 : Math.min(1, dt * 16),
        ox = b.x,
        oz = b.z;
      b.x += (x - b.x) * k;
      b.z += (z - b.z) * k;
      const vx = (b.x - ox) / Math.max(dt, 1e-3),
        vz = (b.z - oz) / Math.max(dt, 1e-3),
        v = Math.hypot(vx, vz),
        moving = v > 0.25 && !far;
      let want = 0;
      if (moving) want = Math.atan2(vx, vz);
      else if (b.face != null) want = b.face;
      else if (w.station && STATIONS[w.station]) want = Math.atan2(X(STATIONS[w.station].x) - b.x, Z(STATIONS[w.station].y) - b.z);
      want = clamp(want, -1.25, 1.25); // always turned enough toward you to see a face
      b.yaw += (want - b.yaw) * Math.min(1, dt * 10);
      const work = !!w.act && ["pack", "paint", "assemble", "service"].includes(w.act.kind) && w.act.until > s.t && this.running;
      poseBot(b, { dt, t, v, moving, work, up: !!w.holding && w.act?.kind !== "paint" });
      b.held = w.holding?.id ?? null;
      const tb = w.act?.kind === "paint" && w.holding && this.mach[w.station]?.table;
      if (tb) {
        const m = this.mach[w.station],
          h = w.holding;
        seen.add(h.id);
        this.item(h, "paint" + w.station, m.position.x + tb.x, m.position.y + tb.y, m.position.z + tb.z, 1.45, dt, t * 7);
        const it = this.items.get(h.id),
          k = clamp((s.t - w.act.start) / Math.max(0.01, w.act.until - w.act.start), 0, 1);
        it.wet ??= mat(M.COLOR[h.color], 0.28).clone();
        it.wet.color.set(M.COLOR[h.color]).lerp(new T.Color(M.COLOR[w.act.a.color]), clamp((k - 0.35) * 5, 0, 1));
        it.wet.roughness = 0.12;
        it.o.userData.tint.material = it.wet;
      } else if (w.holding) {
        seen.add(w.holding.id);
        this.item(w.holding, w.id, b.x, b.g.position.y + (w.isPlayer ? 1.36 : 1.33), b.z + 0.04, 1.2, dt, b.yaw);
        if (w.holding.kind !== "widget") this.items.get(w.holding.id).o.userData.build(1);
      }
    }
    for (const [id, b] of this.bots)
      if (!alive.has(id)) {
        this.root.remove(b.g);
        this.bots.delete(id);
      }
    const sel = this.sel && this.bots.get(this.sel);
    this.ring.visible = !!sel;
    if (sel) {
      this.ring.position.set(sel.x, 0.02, sel.z);
      this.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.04);
    }
    for (const [id, i] of this.items)
      if (!seen.has(id)) {
        this.root.remove(i.o);
        this.items.delete(id);
      }
    // boxes hop into the truck; a full contract sends it off
    this.flying = this.flying.filter((f) => {
      f.k = Math.min(1, f.k + dt * 2.2);
      const n = f.n % 24,
        lx = -1.2 + (n % 4) * 0.46,
        ly = 0.58 + Math.floor(n / 8) * 0.3,
        lz = -0.28 + (Math.floor(n / 4) % 2) * 0.5,
        to = new T.Vector3(this.truck.position.x - lz, ly - 0.28, this.truck.position.z + lx);
      f.o.position.lerpVectors(f.from, to, ease(f.k));
      f.o.position.y += Math.sin(f.k * Math.PI) * 0.9;
      f.o.rotation.y = f.k * Math.PI * 1.5;
      if (f.k >= 1) {
        this.root.remove(f.o);
        this.truck.add(f.o);
        f.o.position.set(lx, ly, lz);
        f.o.rotation.y = 0;
        this.pile.push(f.o);
        this.bounce = 1;
      }
      return f.k < 1;
    });
    this.bounce = Math.max(0, (this.bounce ?? 0) - dt * 3);
    this.truck.position.y = -0.28 - Math.sin(this.bounce * Math.PI) * 0.05;
    if (this.leave > 0) {
      this.leave -= dt;
      if (this.leave <= 0 && !this.flying.length) this.truckT = 0;
      else if (this.leave <= 0) this.leave = 0.1;
    }
    if (this.truckT != null) {
      this.truckT += dt;
      const q = this.truckT,
        d = q < 1.8 ? q * q * 5.5 : q < 2.4 ? -19 : -19 * (1 - ease(Math.min(1, (q - 2.4) / 1.7)));
      if (q >= 1.8 && this.pile.length) {
        this.pile.forEach((o) => this.truck.remove(o));
        this.pile = [];
      }
      this.truck.position.z = this.truckHome + d;
      this.truck.userData.wheels.forEach((k) => (k.rotation.z = -d * 3.4));
      if (q > 4.1) {
        this.truckT = null;
        this.truck.position.z = this.truckHome;
      }
    }
  }
  /** Keep this item's model where it belongs; when it changes hands it hops there. */
  item(it, place, x, y, z, scale, dt, yaw = 0) {
    let i = this.items.get(it.id),
      sig = it.kind + (it.color ?? "");
    if (!i) {
      const o = M.itemOf(it);
      this.root.add(o);
      i = { o, place, k: 1, sig, from: new T.Vector3(x, y, z) };
      if (it.kind === "widget" && place === "SUPPLY" && this.t > 0.5) {
        i.k = 0;
        i.from.set(x, y + 0.5, z - 0.5);
      }
      this.items.set(it.id, i);
    }
    if (i.wet && !place.startsWith("paint")) {
      i.wet = null;
      i.sig = "";
    }
    if (i.sig !== sig && it.kind === "widget") {
      i.sig = sig;
      i.o.userData.tint.material = mat(M.COLOR[it.color], 0.28);
    }
    if (i.place !== place) {
      i.place = place;
      i.from.copy(i.o.position);
      i.k = 0;
    }
    i.k = Math.min(1, i.k + dt * 4.5);
    const k = ease(i.k);
    i.o.position.set(
      i.from.x + (x - i.from.x) * k,
      i.from.y + (y - i.from.y) * k + Math.sin(i.k * Math.PI) * 0.35 * (i.k < 1 ? 1 : 0),
      i.from.z + (z - i.from.z) * k,
    );
    if (!it.building) i.o.scale.setScalar(scale);
    i.o.rotation.y = yaw * k;
  }

  // ---------- where things are on the screen ----------
  headPx(id) {
    const b = this.bots.get(id);
    return b && this.w.toPx(new T.Vector3(b.x, 1.35 + b.g.position.y, b.z));
  }
  footPx(id) {
    const b = this.bots.get(id);
    return b && this.w.toPx(new T.Vector3(b.x, 0, b.z + 0.42));
  }
  machPx(k, y = 1.6) {
    const m = this.mach[k];
    return m && this.w.toPx(new T.Vector3(m.position.x, y, m.position.z));
  }
  blueprint(on) {
    this.floorM.map = on ? FLOOR_BLUE : FLOOR_DAY;
    this.floorM.needsUpdate = true;
    this.slotMarks.visible = on;
  }
  box(pad = 0) {
    return [
      [-FW / 2 - 0.1 - pad, 0, -FD / 2],
      [FW / 2 + 1.9 + pad, 2.6, FD / 2 + pad],
    ];
  }
}
