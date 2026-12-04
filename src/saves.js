// Saved runs (decision 95). One save per run, named from the license ("Clank & Sons · Mike"). The
// game saves itself at the board, when a shift is laid out or started, and at the end of every
// shift; there's no save button. Saves live in the browser's localStorage for now.
//
// A save is { id, name, owner, savedAt, biz, play }: `biz` is the business (business.js), and
// `play` is the quarter in progress, or null between quarters. `play` holds the quarter's contracts
// (`offers`), the quarter as it stands at the start of the next shift to play (`quarter`, quarter.js),
// whether it's over and waiting to be settled (`over`), and the crew's instructions and
// conversations (`crew`). Continuing puts you at the start of that shift.

const RUNS = "clanker-tycoon:runs";
const SEEN = "clanker-tycoon:tutorial-seen";

const storage = (s) => s ?? globalThis.localStorage;
const readAll = (s) => {
  try { return JSON.parse(storage(s).getItem(RUNS) ?? "{}") ?? {}; } catch { return {}; }
};
const writeAll = (all, s) => {
  try { storage(s).setItem(RUNS, JSON.stringify(all)); return true; } catch { return false; }
};

/** Every saved run, newest first. */
export function listRuns(s) {
  return Object.values(readAll(s)).filter((r) => r?.id && r.biz).sort((a, b) => b.savedAt - a.savedAt);
}

/** Save (or replace) a run. Returns whether it was written. */
export function saveRun(run, s) {
  const all = readAll(s);
  all[run.id] = JSON.parse(JSON.stringify(run));
  return writeAll(all, s);
}

export function loadRun(id, s) {
  return readAll(s)[id] ?? null;
}

export function deleteRun(id, s) {
  const all = readAll(s);
  delete all[id];
  return writeAll(all, s);
}

/** The first New run plays the tutorial; after that it's remembered in the browser. */
export function tutorialSeen(s) {
  try { return storage(s).getItem(SEEN) === "1"; } catch { return false; }
}
export function markTutorialSeen(s) {
  try { storage(s).setItem(SEEN, "1"); } catch {}
}

/** A new run's id. */
export const newRunId = () => `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** "2 hours ago", "Yesterday", "Nov 17": when a run was last saved, said plainly. */
export function savedAgo(at, now = Date.now()) {
  const min = Math.round((now - at) / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} ${min === 1 ? "minute" : "minutes"} ago`;
  const h = Math.round(min / 60);
  const day = (t) => new Date(t).toDateString();
  if (h < 24 && day(at) === day(now)) return `${h} ${h === 1 ? "hour" : "hours"} ago`;
  if (day(at) === day(now - 86400000)) return "Yesterday";
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
