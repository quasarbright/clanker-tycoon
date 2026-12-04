// Saved runs (decision 95): one per run, newest first, deleted by id; "seen the tutorial" remembered.
import { test } from "node:test";
import assert from "node:assert/strict";
import { listRuns, saveRun, loadRun, deleteRun, tutorialSeen, markTutorialSeen, savedAgo } from "../src/saves.js";

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const run = (id, savedAt) => ({ id, name: id, owner: "Mike", savedAt, biz: { quarters: 0 }, play: null });

test("runs are listed newest first, replaced by id, and deleted by id", () => {
  const s = memory();
  saveRun(run("a", 1), s); saveRun(run("b", 3), s); saveRun(run("c", 2), s);
  assert.deepEqual(listRuns(s).map((r) => r.id), ["b", "c", "a"]);
  saveRun(run("a", 9), s); // saving again replaces it
  assert.deepEqual(listRuns(s).map((r) => r.id), ["a", "b", "c"]);
  deleteRun("b", s);
  assert.deepEqual(listRuns(s).map((r) => r.id), ["a", "c"]);
  assert.equal(loadRun("b", s), null);
  assert.equal(loadRun("c", s).name, "c");
});

test("a save is a copy: changing the run afterwards doesn't change what's on file", () => {
  const s = memory(), r = run("a", 1);
  saveRun(r, s);
  r.biz.quarters = 5;
  assert.equal(loadRun("a", s).biz.quarters, 0);
});

test("broken or missing storage never throws", () => {
  const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.deepEqual(listRuns(broken), []);
  assert.equal(saveRun(run("a", 1), broken), false);
  assert.equal(tutorialSeen(broken), false);
  markTutorialSeen(broken);
});

test("the tutorial is remembered once seen", () => {
  const s = memory();
  assert.equal(tutorialSeen(s), false);
  markTutorialSeen(s);
  assert.equal(tutorialSeen(s), true);
});

test("last saved is said plainly", () => {
  const now = new Date(2026, 11, 4, 15, 0).getTime();
  assert.equal(savedAgo(now - 10e3, now), "Just now");
  assert.equal(savedAgo(now - 5 * 60e3, now), "5 minutes ago");
  assert.equal(savedAgo(now - 2 * 3600e3, now), "2 hours ago");
  assert.equal(savedAgo(new Date(2026, 11, 3, 20, 0).getTime(), now), "Yesterday");
  assert.equal(savedAgo(new Date(2026, 10, 17, 9, 0).getTime(), now), "Nov 17");
});
