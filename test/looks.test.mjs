import { test } from "node:test";
import assert from "node:assert/strict";
import { ownerHeadSVG, OWNER_PHOTOS, ownerPhoto } from "../src/looks.js";

test("four newspaper photos: same head, hat and shadow, a different face each, Mike's picks only", () => {
  assert.deepEqual(OWNER_PHOTOS.map((p) => p.face), ["shocked", "awkward", "bite", "blushing"]);
  const shared = (svg) => svg.match(/<(circle|path|rect|ellipse)[^>]*class="(face|chin|dome|seam|shine|band)"[^>]*>/g).join("");
  const svgs = OWNER_PHOTOS.map((p) => ownerHeadSVG(p.face));
  for (const s of svgs) { assert.equal(shared(s), shared(svgs[0])); assert.match(s, /class="shadow"/); assert.match(s, /class="eye"/); }
  assert.equal(new Set(svgs).size, 4);
  assert.equal(ownerPhoto(1), ownerPhoto(5));
  assert.equal(OWNER_PHOTOS[0].caption("X"), "The owner of X, moments after hearing the news.");
  for (const p of OWNER_PHOTOS.slice(1)) assert.equal(p.caption("X"), "The owner of X, reached for comment.");
});
