// Small pictures of the 3D models for the lists, tickets and cards, each drawn once and kept. The
// same models as the floor, so a robot in the crew list looks like the robot you see working.
import * as M from "./models.js";

const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const shot = (key, make, view) => {
  try { return M.Thumbs(key, make, view); } catch { return BLANK; } // no WebGL: the words still say it
};
const cap = (s) => s[0].toUpperCase() + s.slice(1);

export const pic = {
  widget: (c) => shot(`widget-${c}`, () => M.widget(c), { pitch: 0.8 }),
  box: (c) => shot(`box-${c}`, () => M.box(c)),
  crate: () => shot("crate", M.crate),
  lender: () => shot("lender", M.lender, { yaw: -0.2 }),
  you: () => shot("you", M.owner, { yaw: -0.3, pitch: 0.2 }),
  truck: () => shot("truck", M.truck, { yaw: -0.5 }),
  tool: (skill) => shot(`tool-${skill}`, () => { const t = M.TOOL[skill](); t.rotation.z = -0.35; return M.group(t); }, { yaw: 0, pitch: 0.1 }),
  robot: (h) => shot(`robot-${h.color}-${h.skills}-${h.attributes}`, () => M.robot(h)),
  /** A machine by its kind ("PAINT"), as `opts` describe it: its size, and whether it's the sturdy one. */
  machine: (kind, { cap: size, sturdy, colors } = {}) => shot(`machine-${kind}-${size}-${sturdy}-${colors}`, () => (
    kind === "PAINT" ? M.MACHINE.PAINT("Paint", !!sturdy)
      : kind === "SUPPLY" ? M.MACHINE.SUPPLY("Supply", colors)
        : kind === "ASSEMBLE" ? M.MACHINE.ASSEMBLE()
          : M.MACHINE[kind](cap(kind.toLowerCase()), size)), { pad: 1.03 }),
};

/** A robot's (or anyone's) face for lists and chat headers. */
export const faceHTML = (h, cls = "") => `<img class="ct-face ${cls}" src="${pic.robot(h)}" alt="" draggable="false">`;
