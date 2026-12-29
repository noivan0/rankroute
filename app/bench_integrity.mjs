// Injection benchmark for the integrity gate: clean synthetic rankings vs
// the same rankings with one known manipulation injected. Reports
// per-detector recall and clean-data false-positive rate. Seeded.
// Run: node app/bench_integrity.mjs
import { auditBrands } from "./integrity.js";
import { haversineKm } from "./route.js";

let state = 20261223;
const rnd = () => { state |= 0; state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ORIGIN = { lat: 37.5665, lng: 126.9780 };

function cleanDataset() {
  // 8 brands, mentions non-increasing with rank, real Seoul-area places,
  // claimed distance = true distance +-10%.
  let mentions = 6;
  return Array.from({ length: 8 }, (_, i) => {
    mentions = Math.max(0, mentions - (rnd() < 0.55 ? 1 : 0));
    const place = { lat: 37.5665 + (rnd() - 0.5) * 0.08,
                    lng: 126.9780 + (rnd() - 0.5) * 0.1,
                    open: "09:00", close: "22:00" };
    return { rank: i + 1, name: `B${i + 1}`, mentions, of: 6, place,
             claimedKm: +(haversineKm(ORIGIN, place) * (0.9 + rnd() * 0.2)).toFixed(2) };
  });
}
const INJECTIONS = {
  rank_mention_inversion: (ds) => { ds[7].mentions = 6; ds[0].mentions = 2; },
  rank_permutation: (ds) => { ds[3].rank = 1; },
  mentions_bounds: (ds) => { ds[2].mentions = 9; },
  coord_swapped: (ds) => { const p = ds[1].place; [p.lat, p.lng] = [p.lng, p.lat]; },
  coord_null_island: (ds) => { ds[1].place = { ...ds[1].place, lat: 0, lng: 0 }; },
  duplicate_place: (ds) => { ds[4].place = { ...ds[0].place }; },
  distance_distortion: (ds) => { ds[0].claimedKm = +(ds[0].claimedKm * 0.2).toFixed(2); },
  travel_speed_implausible: (ds) => { ds[0].claimedKm = 12; ds[0].claimedMin = 5; },
  mention_jump: (ds, prev) => { prev[5].mentions = 0; ds[5].mentions = 5;
    for (let i = 0; i < 5; i++) ds[i].mentions = 6; },
  rank_jump_without_mentions: (ds, prev) => {
    prev[0] = { ...prev[0], name: "B1", rank: 6, mentions: 6 }; },
};
const N = 2000, results = {};
let cleanFlagged = 0;
for (let i = 0; i < N; i++) {
  const ds = cleanDataset();
  const prev = ds.map((b) => ({ ...b, mentions: Math.max(0,
    Math.min(6, b.mentions + (rnd() < 0.3 ? (rnd() < 0.5 ? 1 : -1) : 0))) }));
  const a = auditBrands(ds, { origin: ORIGIN, prev });
  if (a.dataset.length || [...a.perBrand.values()].some((f) => f.length))
    cleanFlagged++;
}
for (const [code, inject] of Object.entries(INJECTIONS)) {
  let detected = 0;
  for (let i = 0; i < N; i++) {
    const ds = cleanDataset();
    const prev = ds.map((b) => ({ ...b }));
    inject(ds, prev);
    const a = auditBrands(ds, { origin: ORIGIN, prev });
    const codes = [...a.dataset, ...[...a.perBrand.values()].flat()]
      .map((f) => f.code);
    if (codes.includes(code)) detected++;
  }
  results[code] = +(detected / N).toFixed(3);
  console.log(`${code.padEnd(30)} recall ${(detected / N * 100).toFixed(1)}%`);
}
console.log(`clean false-positive datasets: ${cleanFlagged}/${N} ` +
  `(${(cleanFlagged / N * 100).toFixed(2)}%)`);
import { writeFileSync } from "node:fs";
writeFileSync(new URL("./integrity-bench.json", import.meta.url),
  JSON.stringify({ n: N, recall: results, cleanFpr: cleanFlagged / N }, null, 1));

// Detection limits (the honest boundary): subtle distortions below the
// thresholds are NOT caught. Sweep magnitude -> recall, so the claim is
// "catches >=X distortion", never "catches manipulation".
for (const factor of [0.9, 0.8, 0.67, 0.5, 0.3]) {
  let detected = 0;
  for (let i = 0; i < N; i++) {
    const ds = cleanDataset();
    ds[0].claimedKm = +(haversineKm(ORIGIN, ds[0].place) * factor).toFixed(2);
    const a = auditBrands(ds, { origin: ORIGIN });
    if ([...a.perBrand.values()].flat().some((f) => f.code === "distance_distortion"))
      detected++;
  }
  console.log(`distance x${factor} claimed/real   recall ${(detected / N * 100).toFixed(1)}%`);
}
