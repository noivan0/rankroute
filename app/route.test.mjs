// node --test app/route.test.mjs  (no API key, mock/sample data only)
import { test } from "node:test";
import assert from "node:assert/strict";
import { haversineKm, isOpenNow, formatDistance, pickRoute } from "./route.js";
import { fetchRankings, routeLinks, escapeHtml, SAMPLE_ORIGIN } from "./adapter.js";

const at = (h, m = 0) => new Date(2026, 11, 22, h, m);

test("haversine: sample origin to sample place A is ~0.53km", () => {
  const km = haversineKm(SAMPLE_ORIGIN, { lat: 37.5700, lng: 126.9820 });
  assert.ok(Math.abs(km - 0.53) < 0.05, km);
  assert.equal(formatDistance(0.53), "530m");
  assert.equal(formatDistance(4.26), "4.3km");
});

test("open-now incl. overnight and unknown hours", () => {
  assert.equal(isOpenNow({ open: "09:00", close: "22:00" }, at(12)), true);
  assert.equal(isOpenNow({ open: "09:00", close: "22:00" }, at(23)), false);
  assert.equal(isOpenNow({ open: "17:00", close: "02:00" }, at(1)), true);  // overnight
  assert.equal(isOpenNow({ open: "17:00", close: "02:00" }, at(12)), false);
  assert.equal(isOpenNow({}, at(12)), null); // never guessed
});

test("pick = highest AI rank that is open and within range", async () => {
  const d = await fetchRankings("restaurant", null);
  const noon = pickRoute(d.brands, SAMPLE_ORIGIN, at(12));
  assert.equal(noon.pick.name, "샘플브랜드 A"); // rank1, 0.53km, open
  const late = pickRoute(d.brands, SAMPLE_ORIGIN, at(23, 30));
  assert.equal(late.pick.name, "샘플브랜드 B"); // A closed 22:00, C far (>3km)
  assert.equal(late.ordered[0].name, "샘플브랜드 B");
  const dawn = pickRoute(d.brands, SAMPLE_ORIGIN, at(3));
  assert.equal(dawn.pick.name, "샘플브랜드 B"); // near-24h sample place
  const none = pickRoute(
    [{ rank: 1, name: "x", place: { lat: 37.57, lng: 126.98, open: "09:00", close: "10:00" } }],
    SAMPLE_ORIGIN, at(3));
  assert.equal(none.pick, null); // nothing reachable -> honest null
});

test("adapter: category guard, cache round-trip, corrupt cache", async () => {
  await assert.rejects(fetchRankings("nope", null), /unknown category/);
  const store = new Map();
  const fake = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const a = await fetchRankings("cafe", fake);
  assert.equal(a.source, "GenRank.com"); assert.match(a.page, /genrank\.com/);
  assert.equal(store.size, 1);
  const b = await fetchRankings("cafe", fake);
  assert.deepEqual(b, a);
  const corrupt = { getItem: () => "{broken", setItem: () => {} };
  assert.equal((await fetchRankings("western", corrupt)).brands.length, 3);
});

test("route links encode, html escaped (API names are untrusted)", () => {
  assert.match(routeLinks("A&B 치킨").map, /A%26B/);
  assert.equal(escapeHtml('<img onerror="x">'), "&lt;img onerror=&quot;x&quot;&gt;");
});
