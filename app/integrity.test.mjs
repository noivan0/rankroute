// node --test app/integrity.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { auditBrands, gatedPick } from "./integrity.js";

const ORIGIN = { lat: 37.5665, lng: 126.9780 };
const at = (h) => new Date(2026, 11, 22, h, 0);
const brand = (rank, name, mentions, extra = {}) => ({ rank, name, mentions,
  of: 6, place: { lat: 37.57, lng: 126.982, open: "09:00", close: "22:00" },
  ...extra });

test("clean ranking passes audit, pick is rank 1", () => {
  const ds = [brand(1, "A", 5), brand(2, "B", 4,
    { place: { lat: 37.562, lng: 126.974, open: "09:00", close: "22:00" } })];
  const { pick, datasetFlags } = gatedPick(ds, ORIGIN, at(12));
  assert.equal(pick.name, "A"); assert.deepEqual(datasetFlags, []);
});

test("manipulated #1 (rank/mention inversion) can never be the pick", () => {
  const ds = [brand(1, "Fake", 2), brand(2, "Real", 6,
    { place: { lat: 37.562, lng: 126.974, open: "09:00", close: "22:00" } })];
  const { ordered, pick } = gatedPick(ds, ORIGIN, at(12));
  assert.equal(pick, null); // both sides of a contradiction are untrusted
  assert.ok(ordered.find((b) => b.name === "Fake").flags
    .some((f) => f.code === "rank_mention_inversion"));
});

test("distance distortion and swapped coords are high severity", () => {
  const ds = [brand(1, "A", 5, { claimedKm: 0.1 }),
              brand(2, "B", 4, { place: { lat: 126.982, lng: 37.57,
                open: "09:00", close: "22:00" } })];
  const { perBrand } = auditBrands(ds, { origin: ORIGIN });
  assert.ok(perBrand.get("A").some((f) => f.code === "distance_distortion"));
  assert.ok(perBrand.get("B").some((f) => f.code === "coord_swapped"));
});

test("rank jump without mention growth vs previous week", () => {
  const ds = [brand(1, "A", 3)];
  const prev = [{ rank: 5, name: "A", mentions: 4, of: 6 }];
  const { perBrand } = auditBrands(ds, { origin: ORIGIN, prev });
  assert.ok(perBrand.get("A")
    .some((f) => f.code === "rank_jump_without_mentions"));
});
