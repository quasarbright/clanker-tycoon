// The factory behind the main menu: a small crew at work on a contract that never ends. It's the
// real sim with hand-written programs, so there's no model call and nothing is saved or logged.
import { newGame, step, setProgram, addWorker } from "./sim.js";
import { parseProgram } from "./lang.js";
import { CANDIDATES } from "./brains.js";
import { positionsOf } from "./floor.js";

export const HAUL = `while (needsAny() > 0) { if (holding() == "nothing") { move("SUPPLY"); pickUp("red"); } if (count("PACK", "red") < 3 && space("PACK") > 1) { move("PACK"); putDown(); } else { wait(0.5); } }`;
export const PACK = `while (needsAny() > 0) { move("PACK"); let c = "none"; if (count("PACK", "blue") >= 3) c = "blue"; if (c == "none" && count("PACK", "red") >= 3) c = "red"; if (c != "none") pack(c); if (boxes("PACK") > 0) { pickUpBox(); move("DOCK"); putDown(); } else if (c == "none") wait(0.6); }`;
export const PAINT = `while (needsAny() > 0) { if (holding() == "nothing") { move("SUPPLY"); pickUp("red"); } if (wear("PAINT") >= 100) { wait(0.5); } else { if (holding() == "red") { move("PAINT"); paint("blue"); } if (holding() == "blue") { if (count("PACK", "blue") < 3) { move("PACK"); putDown(); } else wait(0.5); } } }`;
export const FIX = `while (needsAny() > 0) { if (wear("PAINT") >= 80) { move("PAINT"); service(); } else wait(0.6); }`;

export const DEMO_LEVEL = {
  id: "demo", name: "Demo", ship: "boxes", colors: ["red"], stations: ["SUPPLY", "PAINT", "PACK", "BIN_1", "BIN_2", "DOCK"], pool: [], caps: {},
  order: [{ color: "blue", count: 9999 }, { color: "red", count: 9999 }],
  positions: positionsOf({ at: { BIN_1: 0, PAINT: 1, PACK: 4, SUPPLY: 3, BIN_2: 6 } }),
};

/** A running game for the menu, already mid-shift. */
export function demoGame() {
  const g = newGame(DEMO_LEVEL, [], 7);
  for (const [id, src] of [["blip", HAUL], ["pip", PACK], ["vex", PAINT], ["rusty", FIX]]) setProgram(g, addWorker(g, CANDIDATES.find((c) => c.id === id)), parseProgram(src));
  for (let i = 0; i < 700; i++) step(g, 1 / 30);
  g.events.length = 0;
  return g;
}
