// The 3D world: the renderer, the light (day and night) and the camera.
import * as T from "three";
import { envFor } from "./models.js";
export const X = (gx) => (gx - 50) / 8,
  Z = (gy) => (gy - 32) / 8,
  GX = (x) => x * 8 + 50,
  GY = (z) => z * 8 + 32;
export const ease = (k) => k * k * (3 - 2 * k),
  clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- the world ----------
export class World {
  constructor(canvas) {
    this.canvas = canvas;
    // `window.ctSlowDraw` (the browser tests, on software 3D): draw a coarse picture at most every so many ms. Where
    // things are on the screen is still worked out every frame.
    this.every = globalThis.ctSlowDraw ?? 0;
    this.drawn = -1e9;
    const r = (this.r = new T.WebGLRenderer({ canvas, antialias: !this.every, powerPreference: "high-performance" }));
    r.outputColorSpace = T.SRGBColorSpace;
    r.shadowMap.enabled = !this.every;
    r.shadowMap.type = T.PCFSoftShadowMap;
    this.scene = new T.Scene();
    this.cam = new T.PerspectiveCamera(24, 1, 1, 120);
    this.envs = { day: envFor(r, false), night: envFor(r, true) };
    this.hemi = new T.HemisphereLight("#ffffff", "#8f86b8", 0.6);
    this.sun = new T.DirectionalLight("#fff2dc", 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 5;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.groundM = new T.MeshStandardMaterial({ roughness: 1 });
    const ground = new T.Mesh(new T.PlaneGeometry(260, 260), this.groundM);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.36;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.pose = { t: new T.Vector3(), d: 30, pitch: 0.9, yaw: 0, ox: 0, oy: 0 };
    this.goal = null;
    this.jump = false; // true: every new shot cuts instead of gliding (a staged case, src/cases.js)
    this.time = 0;
    this.night = false;
    this.shadowBox(0, 7);
    this.setNight(false);
    this.resize();
  }
  shadowBox(x, half) {
    const s = this.sun.shadow.camera;
    Object.assign(s, { left: -half - 2, right: half + 2, top: half, bottom: -half, near: 1, far: 40 });
    s.updateProjectionMatrix();
    this.sunX = x;
    this.placeSun();
  }
  placeSun() {
    this.sun.target.position.set(this.sunX, 0, 0);
    this.sun.position.set(this.sunX - 5.5, 12, 6.5);
  }
  setNight(n) {
    this.night = n;
    const s = this.scene;
    s.environment = n ? this.envs.night : this.envs.day;
    s.background = new T.Color(n ? "#1b1d20" : "#7fcfc6");
    this.groundM.color.set(n ? "#23282e" : "#5fb0a8");
    this.hemi.intensity = n ? 0.5 : 0.42;
    this.hemi.color.set(n ? "#c3cad3" : "#ffffff");
    this.hemi.groundColor.set(n ? "#2b2d31" : "#b5b0ad");
    this.sun.intensity = n ? 0.55 : 1.75;
    this.sun.color.set(n ? "#c5d3e2" : "#fff1d8");
    this.onNight?.(n);
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight;
    this.w = w;
    this.h = h;
    this.r.setPixelRatio(this.every ? 0.25 : Math.min(devicePixelRatio || 1, 2));
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    if (this.last) this.look(...this.last, true);
  }
  /** Point the camera so `box` (world, [min, max]) fills `rect` (px on the canvas). */
  look(box, rect, { pitch = 0.8, yaw = 0 } = {}, now = false) {
    this.last = [box, rect, { pitch, yaw }];
    const rc = typeof rect === "function" ? rect() : rect;
    const [a, b] = box,
      pts = [];
    for (const x of [a[0], b[0]]) for (const y of [a[1], b[1]]) for (const z of [a[2], b[2]]) pts.push(new T.Vector3(x, y, z));
    const p = { t: new T.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), d: 30, pitch, yaw, ox: 0, oy: 0 },
      v = new T.Vector3(),
      cam = this.cam.clone();
    cam.clearViewOffset();
    for (let i = 0; i < 7; i++) {
      this.put(cam, p);
      let x0 = 1e9,
        x1 = -1e9,
        y0 = 1e9,
        y1 = -1e9;
      for (const q of pts) {
        v.copy(q).project(cam);
        const px = (v.x * this.w) / 2,
          py = (-v.y * this.h) / 2;
        x0 = Math.min(x0, px);
        x1 = Math.max(x1, px);
        y0 = Math.min(y0, py);
        y1 = Math.max(y1, py);
      }
      p.d *= Math.max((x1 - x0) / rc.w, (y1 - y0) / rc.h);
      p.ox = rc.x + rc.w / 2 - this.w / 2 - (x0 + x1) / 2;
      p.oy = rc.y + rc.h / 2 - this.h / 2 - (y0 + y1) / 2;
    }
    if (now || calm || this.jump) {
      this.pose = p;
      this.goal = null;
    } else this.goal = { from: this.pose, to: p, k: 0 };
  }
  put(cam, p) {
    const cp = Math.cos(p.pitch) * p.d;
    cam.position.set(p.t.x + Math.sin(p.yaw) * cp, p.t.y + Math.sin(p.pitch) * p.d, p.t.z + Math.cos(p.yaw) * cp);
    cam.lookAt(p.t);
    cam.updateMatrixWorld(true);
  }
  place() {
    const p = this.pose;
    this.put(this.cam, p);
    this.cam.setViewOffset(this.w, this.h, -p.ox, -p.oy, this.w, this.h);
    this.cam.updateMatrixWorld(true);
  }
  frame(dt, real = dt) {
    this.time += dt;
    if (this.goal) {
      const g = this.goal;
      g.k = Math.min(1, g.k + real / 0.95);
      const k = ease(g.k),
        a = g.from,
        b = g.to,
        L = (m) => a[m] + (b[m] - a[m]) * k;
      this.pose = { t: a.t.clone().lerp(b.t, k), d: L("d"), pitch: L("pitch"), yaw: L("yaw"), ox: L("ox"), oy: L("oy") };
      if (g.k >= 1) this.goal = null;
    }
    this.place();
    if (this.every && performance.now() - this.drawn < this.every) return;
    this.drawn = performance.now();
    this.r.render(this.scene, this.cam);
  }
  /** Jump to where the camera is gliding to. */
  settle() {
    if (this.goal) this.pose = this.goal.to;
    this.goal = null;
    this.place();
  }
  /** Where a world point is on the canvas, in px. */
  toPx(v) {
    const q = v.clone().project(this.cam);
    return { x: ((q.x + 1) / 2) * this.w, y: ((1 - q.y) / 2) * this.h };
  }
  ray(px, py) {
    const r = new T.Raycaster();
    r.setFromCamera(new T.Vector2((px / this.w) * 2 - 1, 1 - (py / this.h) * 2), this.cam);
    return r;
  }
  /** Where the pointer hits a flat plane at height y. */
  onPlane(px, py, y = 0) {
    const v = new T.Vector3();
    return this.ray(px, py).ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -y), v);
  }
}
