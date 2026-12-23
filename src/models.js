// Every physical thing in the game, built in code: robots, you, the lender, items, machines, truck.
// One model per thing. The floor, the shop, the crew list and the tickets all show these same models
// (Thumbs renders them to small pictures), so nothing ever has two looks.
import * as T from "three";
import { STATIONS, RULES, kindOf, capOf, supplyColors } from "./sim.js";

const INK = "#2b2140";
const C = {
  ink: INK,
  teal: "#1d8584",
  tealDk: "#145e62",
  cream: "#f8ecd4",
  yellow: "#ffc62e",
  steel: "#aeb4c4",
  steelDk: "#6b717d",
  dark: "#3d4149",
  wood: "#b9773f",
  woodDk: "#7c4a26",
  red: "#ee4a3e",
  blue: "#3f8bf2",
  green: "#3fbf5b",
  white: "#fbf8f2",
};
const COLOR = { red: C.red, blue: C.blue, green: C.green };

// ---------- materials and geometry, shared ----------
const mats = {};
const mat = (color, rough = 0.5, metal = 0, extra) => {
  const k = color + rough + metal + (extra ? JSON.stringify(extra) : "");
  return (mats[k] ??= new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }));
};
const geos = {};
const memo = (k, f) => (geos[k] ??= f());
/** A box with rounded edges: a subdivided box whose points are pushed onto a rounded shell. */
const rboxGeo = (w, h, d, r = 0.06, s = 3) =>
  memo(`rb${w},${h},${d},${r},${s}`, () => {
    r = Math.min(r, w / 2, h / 2, d / 2);
    const g = new T.BoxGeometry(1, 1, 1, 2 * s + 1, 2 * s + 1, 2 * s + 1),
      p = g.attributes.position,
      n = g.attributes.normal,
      v = new T.Vector3(),
      c = new T.Vector3();
    const place = (t, half) => {
      // the middle cell takes the flat part, the outer cells bend round the corner
      const i = Math.round((t + 0.5) * (2 * s + 1)),
        side = i <= s ? -1 : 1,
        k = i <= s ? i / s : (2 * s + 1 - i) / s;
      return [side * (half - r), side * (1 - k)];
    };
    for (let i = 0; i < p.count; i++) {
      const [cx, dx] = place(p.getX(i), w / 2),
        [cy, dy] = place(p.getY(i), h / 2),
        [cz, dz] = place(p.getZ(i), d / 2);
      c.set(cx, cy, cz);
      v.set(Math.tan((dx * Math.PI) / 4), Math.tan((dy * Math.PI) / 4), Math.tan((dz * Math.PI) / 4)).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
      p.setXYZ(i, c.x + v.x * r, c.y + v.y * r, c.z + v.z * r);
    }
    return g;
  });
const cylGeo = (rt, rb, h, seg = 28) => memo(`cy${rt},${rb},${h},${seg}`, () => new T.CylinderGeometry(rt, rb, h, seg));
const sphGeo = (r) => memo(`sp${r}`, () => new T.SphereGeometry(r, 28, 20));
const mesh = (geo, m, x = 0, y = 0, z = 0, cast = true) => {
  const o = new T.Mesh(geo, typeof m === "string" ? mat(m) : m);
  o.position.set(x, y, z);
  o.castShadow = cast;
  o.receiveShadow = true;
  return o;
};
const rbox = (w, h, d, m, x, y, z, r) => mesh(rboxGeo(w, h, d, r), m, x, y, z);
const cyl = (rt, rb, h, m, x, y, z, seg) => mesh(cylGeo(rt, rb, h, seg), m, x, y, z);
const sph = (r, m, x, y, z) => mesh(sphGeo(r), m, x, y, z);
const group = (...kids) => {
  const g = new T.Group();
  for (const k of kids) if (k) g.add(k);
  return g;
};
const at = (o, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  return o;
};
const extrude = (k, shape, depth, bevel = 0.02) =>
  memo(k, () => {
    const g = new T.ExtrudeGeometry(shape(), {
      depth,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
      curveSegments: 14,
    });
    g.translate(0, 0, -depth / 2);
    return g;
  });

/** A flat picture drawn on a canvas, as a texture. */
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const FONT = '"Bowlby One", "Arial Black", sans-serif';
function fitText(g, text, size, max) {
  do {
    g.font = `${size}px ${FONT}`;
    size -= 2;
  } while (g.measureText(text).width > max && size > 10);
}
/** An enamel sign with a name on it. */
function sign(text, w = 1.1, h = 0.3, bg = "#2a2d33", fg = "#ffffff") {
  const tex = canvasTex(512, Math.round((512 * h) / w), (g, W, H) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    fitText(g, text.toUpperCase(), H * 0.66, W * 0.88);
    g.fillText(text.toUpperCase(), W / 2, H * 0.54);
  });
  const face = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tex, roughness: 0.35 }));
  face.position.z = 0.032;
  const g = group(rbox(w + 0.08, h + 0.08, 0.06, mat(bg, 0.35), 0, 0, 0, 0.03), face);
  g.userData.face = face;
  return g;
}

// ---------- items ----------
/** A widget: a chunky little gear. */
const gearShape = () => {
  const s = new T.Shape(),
    n = 8;
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * Math.PI * 2,
      out = i % 4 < 2,
      r = out ? 0.165 : 0.122;
    s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const h = new T.Path();
  h.absarc(0, 0, 0.052, 0, Math.PI * 2, true);
  s.holes.push(h);
  return s;
};
const widget = (color) => {
  const g = group();
  const m = mesh(extrude("gear", gearShape, 0.09, 0.018), mat(COLOR[color], 0.28), 0, 0.065, 0);
  m.rotation.x = -Math.PI / 2;
  g.add(m);
  g.userData.tint = m;
  return g;
};
const CARD = mat("#d9a066", 0.85),
  CARD2 = mat("#c68b52", 0.85);
/** A cardboard box, taped in the color of what's inside. */
const box = (color) => {
  const s = 0.4,
    body = rbox(s, 0.3, s * 0.86, CARD, 0, 0.15, 0, 0.018);
  const tape = rbox(0.11, 0.008, s * 0.86 + 0.012, mat(COLOR[color], 0.35), 0, 0.302, 0, 0.004),
    front = rbox(0.11, 0.1, 0.008, mat(COLOR[color], 0.35), 0, 0.256, s * 0.43, 0.004);
  const flapL = group(rbox(s * 0.48, 0.012, s * 0.86, CARD2, s * 0.24, 0, 0, 0.005)),
    flapR = group(rbox(s * 0.48, 0.012, s * 0.86, CARD2, -s * 0.24, 0, 0, 0.005));
  flapL.position.set(-s / 2, 0.302, 0);
  flapR.position.set(s / 2, 0.302, 0);
  const label = rbox(0.13, 0.1, 0.008, mat(C.white, 0.6), 0.1, 0.12, s * 0.43, 0.004);
  const g = group(body, tape, front, flapL, flapR, label);
  const dot = cyl(0.03, 0.03, 0.012, mat(COLOR[color], 0.3), 0.1, 0.12, s * 0.43 + 0.004);
  dot.rotation.x = Math.PI / 2;
  g.add(dot);
  /** 0: open flaps, just started. 1: closed and taped. */
  g.userData.build = (p) => {
    const a = (1 - Math.min(1, p / 0.7)) * 2.2;
    flapL.rotation.z = a;
    flapR.rotation.z = -a;
    const k = Math.max(0, (p - 0.7) / 0.3);
    tape.visible = front.visible = k > 0;
    tape.scale.z = Math.max(0.01, k);
    front.visible = k >= 1;
  };
  g.userData.build(1);
  return g;
};
/** A crate: dark X-braced wood with metal corners, never mistaken for a box. */
const crate = () => {
  const w = 0.5,
    h = 0.4,
    d = 0.42,
    dk = mat("#6b4220", 0.8),
    rim = mat("#8a5a2c", 0.75),
    g = group(rbox(w - 0.04, h - 0.02, d - 0.04, dk, 0, h / 2, 0, 0.01));
  for (const y of [0.03, h - 0.03]) {
    g.add(
      rbox(w, 0.06, 0.04, rim, 0, y, d / 2 - 0.01, 0.01),
      rbox(w, 0.06, 0.04, rim, 0, y, -d / 2 + 0.01, 0.01),
      rbox(0.04, 0.06, d, rim, w / 2 - 0.01, y, 0, 0.01),
      rbox(0.04, 0.06, d, rim, -w / 2 + 0.01, y, 0, 0.01),
    );
  }
  for (const s of [1, -1]) {
    const b = rbox(0.055, 0.5, 0.03, rim, 0, h / 2, d / 2 - 0.008, 0.01);
    b.rotation.z = s * 0.9;
    g.add(b);
  }
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      for (const y of [0.035, h - 0.035]) g.add(rbox(0.075, 0.085, 0.075, mat(C.steel, 0.35, 0.5), x * (w / 2 - 0.02), y, z * (d / 2 - 0.02), 0.012));
  g.add(rbox(0.3, 0.012, 0.13, mat(C.cream, 0.7), 0, h, 0, 0.005));
  ["red", "blue", "green"].forEach((c, i) => g.add(cyl(0.036, 0.036, 0.02, mat(COLOR[c], 0.3), -0.09 + i * 0.09, h + 0.008, 0)));
  /** Boards come together from the ground up. */
  g.userData.build = (p) => g.scale.set(1, 0.25 + 0.75 * p, 1);
  return g;
};
const itemOf = (it) => (it.kind === "crate" ? crate() : it.kind === "box" ? box(it.colors[0]) : widget(it.color));

// ---------- tools (skills) ----------
const handle = (m, l = 0.3, r = 0.03) => cyl(r, r, l, m, 0, 0, 0, 14);
const TOOL = {
  packing: () => {
    // a tape gun
    const g = group(rbox(0.09, 0.2, 0.07, C.red, 0, -0.03, 0, 0.03), rbox(0.24, 0.05, 0.06, mat(C.steel, 0.35, 0.5), 0.06, 0.1, 0, 0.015));
    const roll = mesh(
      memo("roll", () => new T.TorusGeometry(0.09, 0.04, 12, 24)),
      mat("#e2b36f", 0.4),
      0,
      0.2,
      0,
    );
    g.add(roll);
    return g;
  },
  painting: () => {
    // a paintbrush, dipped in blue
    const g = group(
      handle(mat(C.wood, 0.5), 0.3, 0.028),
      rbox(0.13, 0.08, 0.07, mat(C.steel, 0.3, 0.6), 0, 0.17, 0, 0.015),
      rbox(0.13, 0.15, 0.065, mat(C.blue, 0.4), 0, 0.27, 0, 0.032),
    );
    return g;
  },
  assembly: () => {
    // a screwdriver
    const b = cyl(0.018, 0.018, 0.24, mat(C.steel, 0.3, 0.7), 0, 0.2, 0, 10);
    return group(rbox(0.09, 0.2, 0.09, C.yellow, 0, 0, 0, 0.035), b, rbox(0.055, 0.05, 0.015, mat(C.steel, 0.3, 0.7), 0, 0.33, 0, 0.005));
  },
  repair: () => {
    // a spanner
    const shape = () => {
      const s = new T.Shape();
      s.moveTo(-0.03, -0.16);
      s.lineTo(0.03, -0.16);
      s.lineTo(0.03, 0.1);
      s.absarc(0, 0.18, 0.1, -1.25, 1.02, false);
      s.lineTo(0.035, 0.17);
      s.lineTo(-0.035, 0.17);
      s.absarc(0, 0.18, 0.1, 2.12, 4.39, false);
      s.closePath();
      return s;
    };
    return group(mesh(extrude("wrench", shape, 0.035, 0.012), mat(C.steel, 0.28, 0.65)));
  },
  foreman: () => {
    // a clipboard
    const g = group(
      rbox(0.26, 0.34, 0.03, C.wood, 0, 0.12, 0, 0.02),
      rbox(0.21, 0.27, 0.012, mat(C.white, 0.8), 0, 0.1, 0.018, 0.004),
      rbox(0.12, 0.05, 0.04, mat(C.steel, 0.3, 0.6), 0, 0.28, 0.012, 0.012),
    );
    for (let i = 0; i < 4; i++) g.add(rbox(i % 2 ? 0.1 : 0.15, 0.012, 0.004, mat(C.steelDk), i % 2 ? -0.025 : 0, 0.19 - i * 0.05, 0.026, 0.002));
    return g;
  },
};

// ---------- robots ----------
const EYE = mat("#1d1530", 0.15),
  GLINT = mat("#ffffff", 0.3, 0, { emissive: "#ffffff", emissiveIntensity: 0.35 });
const shade = (hex, k) => "#" + new T.Color(hex).lerp(new T.Color(k < 0 ? INK : "#ffffff"), Math.abs(k)).getHexString();
function eyes(y, z, gap = 0.17, s = 1) {
  const g = group();
  for (const x of [-gap, gap]) {
    const e = sph(0.088, EYE, x, y, z);
    e.scale.set(0.82 * s, 1.18 * s, 0.5);
    const w = sph(0.024, GLINT, x + 0.024, y + 0.042, z + 0.036);
    w.castShadow = false;
    g.add(e, w);
  }
  return g;
}
/** Arms are drawn from the shoulder to wherever the hand is. */
const UP = new T.Vector3(0, 1, 0);
function poseArms(u) {
  u.arms.forEach((a, i) => {
    const d = u.hands[i].position.clone().sub(a.userData.from),
      l = Math.max(0.02, d.length());
    a.position.copy(a.userData.from).addScaledVector(d, 0.5);
    a.scale.y = l;
    a.quaternion.setFromUnitVectors(UP, d.normalize());
  });
}
const armsFor = (body, m, x, y, r = 0.058) =>
  [-1, 1].map((s) => {
    const a = mesh(cylGeo(r, r, 1, 16), m);
    a.userData.from = new T.Vector3(s * x, y, 0.02);
    body.add(a, sph(r * 1.35, m, s * x, y, 0.02));
    return a;
  });
/** A hard hat: dome, brim with a bill at the front, center ridge. Yours is yellow, a foreman's purple. */
function hardhat(color, dkColor) {
  const m = mat(color, 0.25),
    dk = mat(dkColor, 0.35),
    dome = mesh(
      memo("dome", () => new T.SphereGeometry(0.45, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2)),
      m,
    ),
    seam = mesh(
      memo("seam", () => new T.TorusGeometry(0.45, 0.028, 10, 30, Math.PI)),
      dk,
    );
  dome.scale.y = 0.82;
  seam.rotation.y = Math.PI / 2;
  seam.scale.y = 0.84;
  return group(dome, cyl(0.53, 0.53, 0.055, dk, 0, 0.01, 0.05, 40), seam);
}
/**
 * A robot. Skills are tools sticking out of the pack on their back; traits change the body: Fast has
 * wheels, Nimble has white gloves, Steady has big rubber boots. A foreman has a hard hat and a clipboard.
 */
function robot({ color, skills = [], attributes = [], foreman = false }) {
  const g = group(),
    body = group(),
    head = group();
  const main = mat(color, 0.38),
    dk = mat(shade(color, -0.32), 0.5),
    lt = mat(shade(color, 0.5), 0.45),
    joint = mat("#565b66", 0.45, 0.35);
  const fast = attributes.includes("fast"),
    steady = attributes.includes("steady"),
    nimble = attributes.includes("nimble");
  const feet = [],
    wheels = [];
  if (fast) {
    for (const x of [-0.31, 0.31]) {
      const w = group(cylX(0.18, 0.13, mat(C.dark, 0.75)), cylX(0.095, 0.15, mat(C.steel, 0.35, 0.4)));
      for (let i = 0; i < 2; i++) {
        const s = rbox(0.155, 0.035, 0.29, mat(C.steelDk, 0.5), 0, 0, 0, 0.01);
        s.rotation.x = (i * Math.PI) / 2;
        w.add(s);
      }
      w.position.set(x, 0.18, 0);
      wheels.push(w);
      g.add(w);
    }
    g.add(cylX(0.05, 0.6, joint, 0, 0.18, 0));
  } else
    for (const x of [-0.14, 0.14]) {
      const f = steady ? rbox(0.25, 0.18, 0.35, mat(C.yellow, 0.35), x * 1.15, 0.09, 0.03, 0.06) : rbox(0.19, 0.12, 0.27, dk, x, 0.06, 0.04, 0.05);
      feet.push(f);
      g.add(f, cyl(0.055, 0.055, 0.2, joint, x, 0.17, 0, 14));
    }
  // a proper little torso with a chest plate, a neck, and a head that isn't bigger than the rest of it
  body.add(
    rbox(0.52, 0.36, 0.38, main, 0, 0.4, 0, 0.12),
    rbox(0.3, 0.17, 0.03, dk, 0, 0.41, 0.186, 0.012),
    sph(0.032, mat(C.yellow, 0.3), -0.07, 0.41, 0.2),
    sph(0.032, lt, 0.03, 0.41, 0.2),
    cyl(0.09, 0.1, 0.12, joint, 0, 0.6, 0),
  );
  head.add(rbox(0.72, 0.52, 0.56, main, 0, 0.27, 0, 0.15), eyes(0.27, 0.288, 0.13, 0.86), rbox(0.55, 0.34, 0.05, lt, 0, 0.265, 0.264, 0.024));
  const bulb = sph(0.055, mat(shade(color, 0.35), 0.25), 0, 0.7, 0);
  if (!foreman) head.add(cyl(0.018, 0.018, 0.16, mat(C.dark), 0, 0.6, 0, 10), bulb);
  for (const x of [-1, 1]) head.add(cylX(0.085, 0.06, joint, x * 0.375, 0.27, 0));
  head.position.y = 0.62;
  body.add(head);
  const arms = armsFor(body, joint, 0.29, 0.47);
  const glove = nimble ? mat("#ffffff", 0.55) : dk,
    hr = nimble ? 0.125 : 0.092,
    hands = [-1, 1].map((s) => {
      const h = sph(hr, glove, s * 0.42, 0.28, 0.14);
      if (nimble) h.add(cylY(0.09, 0.05, mat(C.red, 0.5), 0, 0.1, 0));
      body.add(h);
      return h;
    });
  const tools = ["packing", "painting", "assembly", "repair"].filter((k) => skills.includes(k));
  if (tools.length) {
    // the pack, with a tool per skill standing in it, showing over the head
    body.add(rbox(0.54, 0.56, 0.2, mat("#5a4634", 0.75), 0, 0.56, -0.33, 0.06), rbox(0.57, 0.09, 0.23, mat("#7a6047", 0.7), 0, 0.82, -0.33, 0.03));
    tools.forEach((k, i) => {
      const o = i - (tools.length - 1) / 2,
        t = TOOL[k]();
      t.scale.setScalar(1.3);
      body.add(at(t, o * 0.27, 1.05 - Math.abs(o) * 0.05, -0.35, -0.1, 0, -o * 0.3));
    });
  }
  if (foreman) {
    const t = TOOL.foreman();
    t.scale.setScalar(1.05);
    body.add(at(t, 0.46, 0.26, 0.3, -0.35, -0.2, -0.08));
    const hat = hardhat("#8b5cf6", "#6a3fd4");
    hat.scale.set(0.98, 0.84, 0.86);
    head.add(at(hat, 0, 0.46, 0, -0.12));
  }
  g.add(body);
  g.userData = { body, head, hands, arms, feet, wheels, bulb, eyes: head.children[1], main };
  poseArms(g.userData);
  return g;
}
function cylX(r, h, m, x = 0, y = 0, z = 0) {
  const c = cyl(r, r, h, m, x, y, z);
  c.rotation.z = Math.PI / 2;
  return c;
}
function cylZ(r, h, m, x = 0, y = 0, z = 0) {
  const c = cyl(r, r, h, m, x, y, z);
  c.rotation.x = Math.PI / 2;
  return c;
}
function cylY(r, h, m, x = 0, y = 0, z = 0) {
  return cyl(r, r, h, m, x, y, z);
}
/** You: a round white head in a yellow hard hat with a center seam. */
function owner() {
  const g = group(),
    body = group(),
    head = group(),
    feet = [-0.15, 0.15].map((x) => rbox(0.17, 0.11, 0.24, mat(C.dark), x, 0.055, 0.03, 0.05));
  body.add(rbox(0.46, 0.34, 0.34, mat("#e8562f", 0.6), 0, 0.31, 0, 0.11), rbox(0.47, 0.05, 0.35, mat("#ffe48a", 0.4), 0, 0.3, 0, 0.02));
  head.add(sph(0.4, mat("#fdfaf4", 0.4), 0, 0.36, 0), eyes(0.33, 0.36, 0.14, 1), at(hardhat(C.yellow, "#d99a12"), 0, 0.44, -0.02, -0.3));
  head.position.y = 0.38;
  body.add(head);
  const arms = armsFor(body, mat("#e8562f", 0.6), 0.24, 0.4),
    hands = [-1, 1].map((s) => {
      const h = sph(0.092, mat("#fdfaf4", 0.4), s * 0.38, 0.28, 0.14);
      body.add(h);
      return h;
    });
  g.add(...feet, body);
  g.userData = { body, head, hands, arms, feet, wheels: [], eyes: head.children[1] };
  poseArms(g.userData);
  return g;
}
/** The lender: gray, with dollar signs for eyes. */
function lender() {
  const face = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = "#1d1530";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#5ff09a";
    g.font = `92px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("$", 66, 68);
    g.fillText("$", 190, 68);
  });
  const g = robot({ color: "#b9bfd0" }),
    h = g.userData.head;
  h.remove(g.userData.eyes);
  h.add(rbox(0.6, 0.29, 0.05, mat("#1d1530", 0.2), 0, 0.31, 0.29, 0.02));
  const p = new T.Mesh(new T.PlaneGeometry(0.54, 0.25), new T.MeshBasicMaterial({ map: face, toneMapped: false }));
  p.position.set(0, 0.31, 0.318);
  h.add(p);
  for (let i = 0; i < 4; i++) h.add(rbox(0.055, 0.08, 0.03, mat(C.steelDk), -0.12 + i * 0.08, 0.115, 0.28, 0.01));
  g.userData.bulb.material = mat(C.red, 0.3);
  return g;
}

// ---------- machines ----------
// Every machine stands on the same footplate and hands back where its items sit (slots), its sign and
// a tick(state) that moves the parts that work.
const TW = 2,
  TD = 1.36;
const plate = (color = C.dark) => rbox(TW, 0.1, TD, mat(color, 0.7), 0, 0.05, 0, 0.05);
const grid = (cols, rows, dx, dz, y, z = 0, x = 0) =>
  Array.from(
    { length: cols * rows },
    (_, i) => new T.Vector3(x + ((i % cols) - (cols - 1) / 2) * dx, y, z + (Math.floor(i / cols) - (rows - 1) / 2) * dz),
  );
const post = (h, m, x, z, y = 0.1) => cyl(0.035, 0.035, h, m, x, y + h / 2, z, 12);
const signOn = (g, name, y, z = -0.52, w = 1.4) => {
  const s = sign(name, w, 0.36);
  at(s, 0, y, z, -0.42);
  g.add(s, post(y - 0.1, mat(C.steelDk, 0.4, 0.4), -w * 0.4, z - 0.05), post(y - 0.1, mat(C.steelDk, 0.4, 0.4), w * 0.4, z - 0.05));
  g.userData.sign = s;
};
const slotPads = (g, slots, w, d, y) => slots.forEach((s) => g.add(rbox(w, 0.02, d, mat("#2f3238", 0.8), s.x, y, s.z, 0.008)));

/** A machine's wear, on a round dial big enough to read from across the floor. At 100% it flashes. */
function wearDial() {
  const face = canvasTex(256, 256, (c) => {
    const seg = (a, b, col) => {
      c.strokeStyle = col;
      c.lineWidth = 40;
      c.beginPath();
      c.arc(128, 136, 88, Math.PI * (0.8 + 1.4 * a), Math.PI * (0.8 + 1.4 * b));
      c.stroke();
    };
    c.fillStyle = "#fbf8f0";
    c.fillRect(0, 0, 256, 256);
    seg(0, 0.6, "#2fae55");
    seg(0.6, 0.85, "#ffc02e");
    seg(0.85, 1, "#e23b30");
    c.fillStyle = "#2a2d33";
    c.font = `700 38px Rubik, sans-serif`;
    c.textAlign = "center";
    c.fillText("WEAR", 128, 224);
  });
  const dial = group(cylZ(0.36, 0.09, mat(C.dark, 0.4), 0, 0, 0));
  const disc = new T.Mesh(new T.CircleGeometry(0.315, 40), new T.MeshStandardMaterial({ map: face, roughness: 0.5 }));
  disc.position.z = 0.047;
  const needle = group(rbox(0.04, 0.25, 0.02, mat("#1f2126", 0.4), 0, 0.1, 0, 0.008));
  needle.position.set(0, -0.02, 0.062);
  dial.add(disc, needle, at(cylZ(0.045, 0.04, mat("#1f2126", 0.4)), 0, -0.02, 0.065, Math.PI / 2));
  const rimM = new T.MeshStandardMaterial({ color: C.steel, emissive: "#ff2d20", emissiveIntensity: 0, roughness: 0.3, metalness: 0.3 }),
    rim = mesh(
      memo("rim", () => new T.TorusGeometry(0.35, 0.035, 12, 40)),
      rimM,
    );
  rim.position.z = 0.03;
  dial.add(rim);
  let shown = null;
  return {
    o: dial,
    tick(s) {
      const w = s.wear ?? 0,
        worn = w >= 100;
      shown = shown == null ? w : shown + (w - shown) * Math.min(1, s.dt * 5);
      needle.rotation.z =
        (0.7 - 1.4 * Math.min(1, shown / 100)) * Math.PI + (worn ? Math.sin(s.t * 30) * 0.03 : s.work ? Math.sin(s.t * 23) * 0.02 : 0);
      rimM.emissiveIntensity = worn ? 0.9 + Math.sin(s.t * 8) * 0.7 : 0;
      rimM.color.set(worn ? C.red : C.steel);
      dial.scale.setScalar(worn ? 1.08 + Math.sin(s.t * 8) * 0.05 : 1);
      return shown;
    },
  };
}

const MACHINE = {
  SUPPLY(name = "Supply", colors = ["red"]) {
    // a big open crate, full to the top
    const g = group(plate()),
      slat = mat("#c08a50", 0.8),
      slat2 = mat("#ad7841", 0.8),
      dk = mat("#6b4220", 0.85),
      W = 1.8,
      D = 1.14,
      zc = 0.04;
    g.add(rbox(W - 0.08, 0.4, D - 0.08, dk, 0, 0.3, zc, 0.02));
    [0.2, 0.41, 0.62].forEach((y, i) => {
      const m = i % 2 ? slat2 : slat;
      g.add(
        rbox(W, 0.18, 0.07, m, 0, y, zc + D / 2, 0.02),
        rbox(W, 0.18, 0.07, m, 0, y, zc - D / 2, 0.02),
        rbox(0.07, 0.18, D, m, W / 2, y, zc, 0.02),
        rbox(0.07, 0.18, D, m, -W / 2, y, zc, 0.02),
      );
    });
    for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(rbox(0.13, 0.68, 0.13, dk, x * (W / 2 - 0.01), 0.42, zc + z * (D / 2 - 0.01), 0.02));
    // what's inside, painted on the front
    g.add(rbox(0.56, 0.44, 0.03, mat(C.cream, 0.7), 0, 0.41, zc + D / 2 + 0.045, 0.02));
    colors.forEach((c, i) => {
      const pic = widget(c), n = colors.length;
      pic.scale.setScalar(n > 1 ? 0.62 : 1.05);
      at(pic, n > 1 ? [-0.14, 0.14, 0][i] : 0, n > 1 ? [0.5, 0.5, 0.32][i] : 0.41, zc + D / 2 + 0.05, Math.PI / 2);
      g.add(pic);
    });
    const heap = group(rbox(W - 0.16, 0.1, D - 0.16, mat("#a8261c", 0.7), 0, 0.52, zc, 0.03));
    let a = 5;
    const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 20; i++) {
      const row = Math.floor(i / 5),
        w = widget(colors[i % colors.length]),
        x = ((i % 5) / 4 - 0.5) * 1.22 + (row % 2 ? 0.07 : -0.07),
        z = (row / 3 - 0.5) * 0.74;
      w.scale.setScalar(1.3);
      at(w, x, 0.6 + rnd() * 0.05 + 0.12 * (1 - (x * x) / 0.55) * (1 - (z * z) / 0.2), zc + z, 0.15 + rnd() * 0.5, rnd() * 6, rnd() * 0.6 - 0.3);
      heap.add(w);
    }
    g.add(heap);
    signOn(g, name, 1.34, -0.6);
    const slots = grid(4, 1, 0.4, 0, 0.72, 0.28);
    let k = 0;
    return Object.assign(g, {
      slots,
      tick: (s) => {
        if (s.poke) k = 1;
        k = Math.max(0, k - s.dt * 2.6);
        heap.position.y = Math.abs(Math.sin(k * 9)) * 0.06 * k;
        heap.rotation.z = Math.sin(k * 16) * 0.02 * k;
      },
    });
  },
  PACK(name = "Pack", cap = 6) {
    const cols = cap > 6 ? 5 : 3,
      dx = cap > 6 ? 0.37 : 0.56,
      g = group(plate(), rbox(1.9, 0.12, 1.12, mat(C.wood, 0.6), 0, 0.5, 0.08, 0.04));
    for (const x of [-0.82, 0.82]) g.add(rbox(0.14, 0.38, 0.9, C.teal, x, 0.27, 0.08, 0.04));
    g.add(rbox(1.5, 0.3, 0.05, C.tealDk, 0, 0.27, -0.3, 0.02));
    const slots = grid(cols, 2, dx, 0.47, 0.575, 0.12);
    slotPads(g, slots, dx - 0.07, 0.4, 0.564);
    // the tape arm, on a rail over the bench
    const arm = group(rbox(0.16, 0.13, 0.95, C.yellow, 0, 0, 0, 0.04));
    const roll = mesh(
      memo("roll2", () => new T.TorusGeometry(0.12, 0.055, 12, 26)),
      mat("#e2b36f", 0.4),
      0.15,
      0.02,
      -0.28,
    );
    roll.rotation.y = Math.PI / 2;
    const head = rbox(0.2, 0.16, 0.2, mat(C.steel, 0.35, 0.4), 0, -0.1, 0.1, 0.04);
    arm.add(roll, head);
    arm.position.set(-0.78, 1.16, 0);
    g.add(arm);
    g.add(rbox(1.94, 0.07, 0.09, mat(C.steelDk, 0.4, 0.4), 0, 1.16, -0.52, 0.03));
    signOn(g, name, 1.42, -0.62);
    let x = -0.78;
    return Object.assign(g, {
      slots,
      tick: (s) => {
        const t = s.busy != null ? slots[s.busy].x : -0.78;
        x += (t - x) * Math.min(1, s.dt * 8);
        arm.position.x = x;
        arm.position.y = 1.16 - (s.busy != null ? 0.12 * Math.abs(Math.sin(s.t * 9)) : 0);
        roll.rotation.x += s.busy != null ? s.dt * 9 : 0;
      },
    });
  },
  PAINT(name = "Paint", sturdy = false) {
    // a turntable, a spray gun on an arm, paint tanks, and a wear dial
    const shell = sturdy ? "#7d8592" : C.cream,
      trim = sturdy ? C.steelDk : C.teal,
      g = group(plate(), rbox(1.86, 0.32, 1.1, trim, 0, 0.26, 0.06, 0.07), rbox(1.9, 0.06, 1.14, sturdy ? C.yellow : "#f3e3bd", 0, 0.44, 0.06, 0.03));
    const board = group(rbox(1.36, 0.86, 0.08, shell, 0, 0, 0, 0.05));
    board.position.set(-0.24, 0.88, -0.44);
    g.add(board);
    g.add(rbox(1.42, 0.09, 0.34, trim, -0.24, 1.33, -0.42, 0.04));
    const glass = mat("#dfeef2", 0.1, 0, { transparent: true, opacity: 0.35 });
    ["red", "blue", "green"].forEach((c, i) => {
      const x = -0.66 + i * 0.42;
      g.add(
        cyl(0.135, 0.135, 0.27, mat(COLOR[c], 0.18), x, 1.51, -0.42),
        cyl(0.15, 0.15, 0.36, glass, x, 1.55, -0.42),
        cyl(0.155, 0.155, 0.05, mat(C.steelDk, 0.35, 0.5), x, 1.74, -0.42),
        cyl(0.155, 0.155, 0.05, mat(C.steelDk, 0.35, 0.5), x, 1.39, -0.42),
      );
    });
    // the turntable
    const TX = -0.32,
      TZ = 0.14,
      table = group(cyl(0.37, 0.37, 0.05, mat(C.steel, 0.3, 0.5), 0, 0, 0, 36), cyl(0.3, 0.3, 0.02, mat("#4a4f59", 0.6), 0, 0.03, 0, 36));
    for (let i = 0; i < 4; i++)
      table.add(sph(0.026, mat(C.yellow, 0.3), Math.cos((i * Math.PI) / 2) * 0.335, 0.03, Math.sin((i * Math.PI) / 2) * 0.335));
    table.position.set(TX, 0.5, TZ);
    g.add(table);
    // the gun rides an arm that comes over from the back; the mist is a cone from its tip to the table
    const arm = group(),
      gun = group(
        rbox(0.13, 0.15, 0.34, C.yellow, 0, 0, 0.06, 0.045),
        cylZ(0.045, 0.12, mat(C.steelDk, 0.3, 0.5), 0, 0, -0.16),
        rbox(0.09, 0.19, 0.09, mat(C.dark, 0.5), 0, 0.12, 0.13, 0.03),
      );
    arm.add(
      cyl(0.045, 0.045, 0.62, mat(C.steelDk, 0.35, 0.5), 0, 0.3, 0),
      sph(0.075, mat(C.steelDk, 0.35, 0.5), 0, 0.62, 0),
      at(cyl(0.04, 0.04, 0.42, mat(C.steelDk, 0.35, 0.5)), -0.1, 0.66, 0.17, 1.35, 0, 0.5),
    );
    arm.position.set(0.36, 0.46, -0.18);
    g.add(arm);
    const conM = new T.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0, depthWrite: false }),
      cone = new T.Mesh(
        memo("mist", () => {
          const c = new T.CylinderGeometry(0.03, 0.25, 0.52, 24, 1, true);
          c.translate(0, -0.26, 0);
          c.rotateX(-Math.PI / 2 + Math.PI);
          return c;
        }),
        conM,
      );
    cone.rotation.y = Math.PI;
    cone.position.z = -0.2;
    gun.add(cone);
    gun.position.set(0.2, 1.06, 0.42);
    g.add(gun);
    const aim = new T.Vector3(TX, 0.6, TZ),
      point = () => {
        const p = gun.position,
          d = aim.clone().sub(p).normalize();
        gun.quaternion.setFromUnitVectors(new T.Vector3(0, 0, -1), d);
      };
    point();
    const dial = wearDial();
    at(dial.o, 0.72, 0.98, 0.22, -0.6);
    g.add(dial.o, post(0.42, mat(C.steelDk, 0.4, 0.4), 0.72, 0.12, 0.44));
    // paint splats that build up with the wear
    let q = 11;
    const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647,
      splats = Array.from({ length: 18 }, (_, i) => {
        const m = mat(COLOR[["blue", "red", "green"][i % 3]], 0.3),
          sz = 0.055 + rnd() * 0.07,
          k = group(),
          on = i % 3;
        for (let j = 0; j < 4; j++) {
          const b = cylZ(j ? sz * (0.25 + rnd() * 0.3) : sz, 0.012, m, j ? (rnd() - 0.5) * sz * 3.4 : 0, j ? (rnd() - 0.5) * sz * 3.4 : 0, 0);
          b.castShadow = false;
          k.add(b);
        }
        if (on) k.position.set(-0.68 + rnd() * 0.82, 0.68 + rnd() * 0.42, -0.394 + i * 0.0015);
        else {
          k.rotation.x = -Math.PI / 2;
          const a = rnd() * 6.3;
          k.position.set(TX + Math.cos(a) * (0.47 + rnd() * 0.1), 0.476 + i * 0.0012, TZ + Math.sin(a) * 0.42);
        }
        g.add(k);
        return k;
      });
    if (sturdy) for (const x of [-0.8, -0.4, 0, 0.4, 0.8]) g.add(cylZ(0.035, 0.03, mat(C.yellow, 0.4), x, 0.27, 0.61));
    signOn(g, name, 2.06, -0.56);
    const puffs = Array.from({ length: 12 }, (_, i) => {
      const p = new T.Mesh(
        sphGeo(0.09),
        new T.MeshStandardMaterial({ color: "#fff", transparent: true, opacity: 0, roughness: 1, depthWrite: false }),
      );
      p.userData.a = i / 12;
      g.add(p);
      return p;
    });
    const slots = grid(3, 1, 0.42, 0, 0.47, 0.44, -0.3);
    let spin = 0;
    return Object.assign(g, {
      slots,
      table: new T.Vector3(TX, 0.535, TZ),
      tick: (s) => {
        const wear = dial.tick(s),
          worn = s.wear >= 100,
          work = !!s.work;
        splats.forEach((k, i) => {
          const z = Math.max(0, Math.min(1, (wear - 6 - i * 5) / 5));
          k.visible = z > 0;
          k.scale.set(z || 0.01, z || 0.01, 1);
        });
        spin += ((work ? 7 : 0) - spin) * Math.min(1, s.dt * 6);
        table.rotation.y += spin * s.dt;
        const sw = work ? Math.sin(s.t * 6) : 0;
        gun.position.set(0.2 + sw * 0.05, 1.06 + sw * 0.12, 0.42 - sw * 0.08);
        point();
        gun.position.y += work ? Math.sin(s.t * 40) * 0.006 : 0;
        conM.opacity += ((work ? 0.4 + Math.sin(s.t * 31) * 0.08 : 0) - conM.opacity) * Math.min(1, s.dt * 12);
        if (conM.opacity < 0.01) conM.opacity = 0;
        if (work) conM.color.set(COLOR[s.work] ?? "#fff");
        puffs.forEach((p, i) => {
          p.userData.a += s.dt * (work ? 1.5 : 0.45);
          const a = p.userData.a % 1;
          if (!work && !worn) {
            p.material.opacity *= 0.85;
            if (p.material.opacity < 0.01) p.material.opacity = 0;
            return;
          }
          if (work) {
            const an = i * 2.4 + s.t;
            p.material.color.set(COLOR[s.work] ?? "#fff");
            p.position.set(TX + Math.cos(an) * (0.12 + a * 0.4), 0.6 + a * 0.34, TZ + Math.sin(an) * (0.12 + a * 0.3));
            p.scale.setScalar(0.5 + a * 1.3);
            p.material.opacity = 0.5 * (1 - a) * Math.min(1, a * 6);
          } else {
            p.material.color.set("#63666d");
            p.position.set(TX + Math.sin(i * 7) * 0.35, 0.7 + a * 1.1, TZ - 0.2 + Math.cos(i * 5) * 0.15);
            p.scale.setScalar(0.8 + a * 1.6);
            p.material.opacity = 0.42 * (1 - a) * Math.min(1, a * 5);
          }
        });
      },
    });
  },
  BIN(name = "Bin 1", cap = 5) {
    const rows = cap > 5 ? 2 : 1,
      g = group(plate(), rbox(1.86, 0.1, 1.06, mat("#46606f", 0.6), 0, 0.15, 0.04, 0.03)),
      wall = "#6d93a6";
    const h = 0.36;
    g.add(
      rbox(1.94, h, 0.08, wall, 0, 0.1 + h / 2, 0.58, 0.035),
      rbox(1.94, h + 0.22, 0.08, wall, 0, 0.21 + h / 2, -0.5, 0.035),
      rbox(0.08, h + 0.06, 1.12, wall, -0.93, 0.13 + h / 2, 0.04, 0.035),
      rbox(0.08, h + 0.06, 1.12, wall, 0.93, 0.13 + h / 2, 0.04, 0.035),
    );
    for (const x of [-0.6, 0, 0.6]) g.add(rbox(0.1, h * 0.7, 0.03, "#4f7486", x, 0.1 + h / 2, 0.62, 0.01));
    signOn(g, name, 1.02, -0.6, 1.2);
    return Object.assign(g, { slots: grid(5, rows, 0.35, 0.42, 0.2, 0.04), scale5: 0.86, tick() {} });
  },
  ASSEMBLE(name = "Assembler") {
    const g = group(plate(), rbox(1.9, 0.34, 1.12, C.red, 0, 0.27, 0.06, 0.07), rbox(1.92, 0.05, 1.14, C.yellow, 0, 0.42, 0.06, 0.02));
    const slots = grid(3, 2, 0.58, 0.5, 0.47, 0.08);
    slotPads(g, slots, 0.5, 0.42, 0.455);
    for (const x of [-0.86, 0.86]) g.add(cyl(0.075, 0.075, 0.9, mat(C.steel, 0.25, 0.6), x, 0.9, -0.42));
    g.add(rbox(1.96, 0.24, 0.3, C.red, 0, 1.4, -0.42, 0.08));
    const ram = group(cyl(0.09, 0.09, 0.6, mat(C.steel, 0.25, 0.6), 0, 0.3, 0), rbox(0.62, 0.16, 0.5, C.yellow, 0, 0, 0, 0.05));
    ram.position.set(0, 1.2, -0.12);
    g.add(ram);
    signOn(g, name, 1.84, -0.6, 1.8);
    const dial = wearDial();
    const stand = group(dial.o);
    stand.scale.setScalar(0.8);
    at(stand, 0.98, 0.98, 0.2, -0.6);
    g.add(stand, post(0.5, mat(C.steelDk, 0.4, 0.4), 0.98, 0.1, 0.36));
    return Object.assign(g, {
      slots,
      tick: (s) => {
        dial.tick({ ...s, work: s.busy != null });
        const t = s.busy != null ? slots[s.busy] : null;
        ram.position.x += ((t?.x ?? 0) - ram.position.x) * Math.min(1, s.dt * 8);
        ram.position.y += ((t ? 0.98 + Math.abs(Math.sin(s.t * 6)) * 0.22 : 1.2) - ram.position.y) * Math.min(1, s.dt * 14);
      },
    });
  },
  DOCK(name = "Dock") {
    const g = group(plate("#4b4f58"));
    const rollers = [];
    for (let i = 0; i < 7; i++) {
      const r = cylZ(0.075, 1.05, mat(C.steel, 0.3, 0.5), -0.78 + i * 0.26, 0.17, 0.02);
      rollers.push(r);
      g.add(r);
    }
    g.add(rbox(1.96, 0.14, 0.08, C.yellow, 0, 0.2, 0.6, 0.03), rbox(1.96, 0.14, 0.08, C.yellow, 0, 0.2, -0.56, 0.03));
    signOn(g, name, 1.02, -0.62, 1.2);
    let k = 0;
    return Object.assign(g, {
      slots: [new T.Vector3(0, 0.25, 0)],
      tick: (s) => {
        if (s.poke) k = 1;
        k = Math.max(0, k - s.dt);
        rollers.forEach((r) => (r.rotation.y += s.dt * 12 * k));
      },
    });
  },
};
function desk(ownerName = "Mike") {
  const g = group(
    rbox(2.3, 0.1, 0.78, mat(C.wood, 0.5), 0, 0.56, 0, 0.04),
    rbox(0.5, 0.52, 0.66, mat(C.woodDk, 0.6), -0.84, 0.27, 0, 0.04),
    rbox(0.5, 0.52, 0.66, mat(C.woodDk, 0.6), 0.84, 0.27, 0, 0.04),
    rbox(1.2, 0.34, 0.05, mat(C.woodDk, 0.6), 0, 0.36, -0.28, 0.02),
  );
  for (const y of [0.16, 0.36]) g.add(rbox(0.38, 0.15, 0.03, mat(C.wood, 0.5), 0.84, y, 0.34, 0.02), sph(0.028, mat(C.yellow, 0.3), 0.84, y, 0.37));
  const paper = (x, z, r) => {
    const p = rbox(0.3, 0.012, 0.4, mat(C.white, 0.9), x, 0.618, z, 0.003);
    p.rotation.y = r;
    g.add(p);
  };
  paper(-0.25, 0.02, 0.2);
  paper(-0.18, 0.05, -0.15);
  g.add(cyl(0.08, 0.07, 0.15, mat(C.red, 0.3), 0.32, 0.685, 0.1), cyl(0.066, 0.066, 0.01, mat("#4a2a18", 0.3), 0.32, 0.758, 0.1));
  const lamp = group(
    cyl(0.12, 0.13, 0.04, mat(C.teal), 0, 0.02, 0),
    cyl(0.02, 0.02, 0.42, mat(C.steelDk, 0.4, 0.5), 0, 0.22, 0),
    at(cyl(0.05, 0.16, 0.18, mat(C.teal, 0.35), 0, 0, 0), 0.07, 0.45, 0.04, 0.35, 0, 0.5),
  );
  lamp.position.set(-0.82, 0.61, -0.1);
  g.add(lamp);
  const s = sign(ownerName, 0.86, 0.17, "#1d1530", "#ffc62e");
  at(s, 0.02, 0.43, 0.3, -0.12);
  g.add(s);
  g.userData.plate = s;
  return g;
}
function truck() {
  const g = group(),
    w = "#fbf8f2";
  g.add(
    rbox(3.4, 0.16, 1.2, mat(C.dark, 0.6), 0.2, 0.42, 0, 0.04),
    rbox(2.3, 0.08, 1.36, mat(C.steelDk, 0.5), -0.36, 0.54, 0, 0.02),
    rbox(2.3, 1.05, 0.07, w, -0.36, 1.08, -0.66, 0.03),
    rbox(2.3, 0.62, 0.07, w, -0.36, 0.86, 0.66, 0.03),
    rbox(0.07, 1.05, 1.32, w, 0.78, 1.08, 0, 0.03),
  );
  g.add(rbox(2.32, 0.1, 0.075, C.yellow, -0.36, 1.16, 0.66, 0.02));
  g.add(
    rbox(0.95, 0.95, 1.26, C.yellow, 1.42, 0.98, 0, 0.16),
    rbox(0.42, 0.46, 1.28, mat("#7fd4e8", 0.1, 0.1), 1.6, 1.14, 0, 0.09),
    rbox(0.06, 0.4, 1.0, mat("#7fd4e8", 0.1, 0.1), 1.88, 1.14, 0, 0.03),
    rbox(0.14, 0.16, 1.2, mat(C.steel, 0.3, 0.5), 1.92, 0.5, 0, 0.05),
  );
  for (const z of [-0.42, 0.42]) g.add(cylX(0.09, 0.05, mat("#fff3b0", 0.2, 0, { emissive: "#ffe27a", emissiveIntensity: 0.6 }), 1.91, 0.72, z));
  const wheels = [];
  for (const x of [-0.95, 0.2, 1.4])
    for (const z of [-0.6, 0.6]) {
      const k = group(cylZ(0.27, 0.2, mat("#24262b", 0.85)), cylZ(0.13, 0.22, mat(C.steel, 0.35, 0.4)));
      k.position.set(x, 0.27, z);
      wheels.push(k);
      g.add(k);
    }
  g.userData.wheels = wheels;
  return g;
}

// ---------- light that makes plastic look like plastic ----------
function envFor(renderer, night) {
  const s = new T.Scene(),
    p = new T.PMREMGenerator(renderer),
    b = (w, h, d, x, y, z, c, i) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide }));
      m.position.set(x, y, z);
      s.add(m);
    };
  b(20, 20, 20, 0, 0, 0, night ? "#3a3d42" : "#d3d2d6", night ? 0.55 : 0.34);
  b(7, 0.2, 7, 0, 8, 1, night ? "#ffd9a0" : "#ffffff", night ? 1.3 : 2.6);
  b(0.2, 5, 7, -9, 3, 2, night ? "#aebccb" : "#fff1d8", night ? 0.9 : 1.1);
  b(7, 4, 0.2, 2, 2, 9, night ? "#5c6066" : "#ffffff", 0.7);
  const t = p.fromScene(s, 0.03).texture;
  p.dispose();
  return t;
}

// ---------- pictures of the models, for the UI ----------
const Thumbs = (() => {
  let r, scene, cam;
  const cache = {};
  const init = () => {
    r = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setSize(224, 224, false);
    r.outputColorSpace = T.SRGBColorSpace;
    scene = new T.Scene();
    scene.environment = envFor(r, false);
    const l = new T.DirectionalLight("#fff4e0", 1.9);
    l.position.set(-3, 6, 5);
    scene.add(l, new T.HemisphereLight("#ffffff", "#8f86b8", 0.7));
    cam = new T.PerspectiveCamera(20, 1, 0.1, 50);
  };
  return (key, make, { yaw = -0.35, pitch = 0.32, pad = 1.06 } = {}) => {
    if (cache[key]) return cache[key];
    if (!r) init();
    const o = make();
    o.rotation.y = yaw;
    scene.add(o);
    if (o.tick) o.tick({ dt: 0.1, t: 0, wear: 20 });
    o.updateMatrixWorld(true);
    // fit what's drawn, not the bounding box: project every vertex
    const pts = [],
      v = new T.Vector3();
    o.traverse((m) => {
      if (!m.isMesh || m.material.opacity === 0 || !m.visible) return;
      const p = m.geometry.attributes.position;
      for (let i = 0; i < p.count; i += 3) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).clone());
    });
    const c = new T.Box3().setFromPoints(pts).getCenter(new T.Vector3());
    let d = 8;
    for (let n = 0; n < 5; n++) {
      cam.position.set(c.x, c.y + Math.sin(pitch) * d, c.z + Math.cos(pitch) * d);
      cam.lookAt(c);
      cam.updateMatrixWorld(true);
      cam.updateProjectionMatrix();
      let x0 = 9,
        x1 = -9,
        y0 = 9,
        y1 = -9;
      for (const p of pts) {
        v.copy(p).project(cam);
        x0 = Math.min(x0, v.x);
        x1 = Math.max(x1, v.x);
        y0 = Math.min(y0, v.y);
        y1 = Math.max(y1, v.y);
      }
      const half = Math.tan((cam.fov * Math.PI) / 360) * d,
        up = new T.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      c.addScaledVector(up, ((y0 + y1) / 2) * half);
      c.x += ((x0 + x1) / 2) * half;
      d *= (Math.max(x1 - x0, y1 - y0) / 2) * pad;
    }
    cam.position.set(c.x, c.y + Math.sin(pitch) * d, c.z + Math.cos(pitch) * d);
    cam.lookAt(c);
    r.render(scene, cam);
    scene.remove(o);
    return (cache[key] = r.domElement.toDataURL("image/webp", 0.92));
  };
})();

/** The model for station `k` as this level has it (its size, its sturdiness, what the supply gives). */
const machine = (k, level) => {
  const kind = kindOf(k),
    label = STATIONS[k].label;
  if (kind === "SUPPLY") return MACHINE.SUPPLY(label, supplyColors(level));
  if (kind === "PACK" || kind === "BIN") return MACHINE[kind](label, capOf(level, k));
  if (kind === "PAINT") return MACHINE.PAINT(label, (level.wearOf?.[k] ?? RULES.wear) < RULES.wear);
  return MACHINE[kind](label);
};

export {
  machine,
  poseArms,
  C,
  COLOR,
  mat,
  mesh,
  rbox,
  cyl,
  cylX,
  cylZ,
  sph,
  group,
  at,
  rboxGeo,
  sign,
  canvasTex,
  fitText,
  FONT,
  widget,
  box,
  crate,
  itemOf,
  TOOL,
  robot,
  owner,
  lender,
  MACHINE,
  desk,
  truck,
  envFor,
  Thumbs,
  TW,
  TD,
  shade,
};
