// RankRoute integrity gate — sorting by rank x distance is an afternoon's
// work, and it faithfully amplifies whatever manipulation or distortion is
// in the data: an inflated #1, a fake "nearby" place, swapped coordinates,
// a claimed distance that is not the real distance. The hard problem is
// deciding whether the ranking deserves to be acted on. This module audits
// every brand before pickRoute may recommend it; high-severity flags remove
// a brand from pick eligibility (it stays visible, labelled, never silently
// recommended). Detection quality is measured, not asserted:
// app/bench_integrity.mjs injects known manipulations into clean synthetic
// data and reports per-detector recall and clean-data false-positive rate.
import { haversineKm, pickRoute } from "./route.js";

const KOREA = { lat: [33, 43.5], lng: [124, 132.5] };
const flag = (code, severity, detail) => ({ code, severity, detail });

export function auditBrands(brands, { origin = null, prev = null } = {}) {
  const perBrand = new Map(brands.map((b) => [b.name, []]));
  const dataset = [];
  const ranks = brands.map((b) => b.rank).sort((a, b) => a - b);
  if (ranks.some((r, i) => r !== i + 1))
    dataset.push(flag("rank_permutation", "high",
      `순위가 1..${brands.length} 순열이 아님: ${ranks.join(",")}`));
  const prevByName = new Map((prev ?? []).map((b) => [b.name, b]));

  for (const b of brands) {
    const flags = perBrand.get(b.name);
    if (Number.isFinite(b.mentions) &&
        (!(b.of > 0) || b.mentions < 0 || b.mentions > b.of))
      flags.push(flag("mentions_bounds", "high",
        `추천 수 ${b.mentions}/${b.of} 범위 위반`));
    // Real API rows carry score, not mentions: rank must not contradict it.
    for (const o of brands)
      if (o.rank < b.rank && Number.isFinite(b.score) &&
          Number.isFinite(o.score) && b.score > o.score) {
        const detail = `${b.rank}위(score ${b.score})가 ${o.rank}위(score ${o.score})보다 점수가 높음`;
        flags.push(flag("rank_score_inversion", "high", detail));
        perBrand.get(o.name).push(flag("rank_score_inversion", "high", detail));
      }
    if (Number.isInteger(b.previousRank) && b.previousRank - b.rank >= 10)
      flags.push(flag("rank_jump_prev_week", "medium",
        `전주 ${b.previousRank}위→${b.rank}위 급등, 검증 필요`));
    // Rank must not contradict mention counts: a worse rank with strictly
    // more AI mentions than a better rank is inflation or stale data.
    for (const o of brands)
      if (o.rank < b.rank && Number.isFinite(b.mentions) && Number.isFinite(o.mentions) && b.mentions > o.mentions) {
        // Either side could be the inflated one; a contradiction makes
        // BOTH claims untrustworthy, so both lose pick eligibility.
        const detail = `${b.rank}위(${b.mentions}곳)가 ${o.rank}위(${o.mentions}곳)보다 추천이 많음`;
        flags.push(flag("rank_mention_inversion", "high", detail));
        perBrand.get(o.name).push(flag("rank_mention_inversion", "high", detail));
      }
    const p = prevByName.get(b.name);
    if (p) {
      if (Math.abs(b.mentions - p.mentions) >= 3)
        flags.push(flag("mention_jump", "medium",
          `전주 대비 추천 ${p.mentions}→${b.mentions}곳 급변`));
      if (p.rank - b.rank >= 3 && b.mentions <= p.mentions)
        flags.push(flag("rank_jump_without_mentions", "high",
          `순위 ${p.rank}→${b.rank}위 급등인데 추천 수는 늘지 않음`));
    }
    const place = b.place;
    if (place && Number.isFinite(place.lat) && Number.isFinite(place.lng)) {
      const { lat, lng } = place;
      if (lat === 0 && lng === 0)
        flags.push(flag("coord_null_island", "high", "좌표가 0,0"));
      else if (lat >= KOREA.lng[0] && lat <= KOREA.lng[1] &&
               lng >= KOREA.lat[0] && lng <= KOREA.lat[1])
        flags.push(flag("coord_swapped", "high", "위도/경도가 바뀐 좌표"));
      else if (lat < KOREA.lat[0] || lat > KOREA.lat[1] ||
               lng < KOREA.lng[0] || lng > KOREA.lng[1])
        flags.push(flag("coord_outside_korea", "medium", "국내 범위 밖 좌표"));
      for (const o of brands)
        if (o !== b && o.place && haversineKm(place, o.place) < 0.01)
          flags.push(flag("duplicate_place", "medium",
            `${o.name}와 같은 좌표의 지점`));
      if (origin && Number.isFinite(b.claimedKm)) {
        const real = haversineKm(origin, place);
        const ratio = real > 0 ? b.claimedKm / real : Infinity;
        if (Math.abs(b.claimedKm - real) > 0.3 && (ratio > 1.5 || ratio < 0.67))
          flags.push(flag("distance_distortion", "high",
            `표시 거리 ${b.claimedKm}km, 실제 직선 ${real.toFixed(2)}km`));
      }
      if (Number.isFinite(b.claimedKm) && Number.isFinite(b.claimedMin) &&
          b.claimedMin > 0 && (b.claimedKm / b.claimedMin) * 60 > 90)
        flags.push(flag("travel_speed_implausible", "medium",
          `${b.claimedKm}km를 ${b.claimedMin}분 — 도심 이동 속도 초과`));
    }
  }
  return { perBrand, dataset };
}

/** pickRoute, but high-severity-flagged brands can never be the pick. */
export function gatedPick(brands, origin, now = new Date(), opts = {}) {
  const audit = auditBrands(brands, { origin, prev: opts.prev });
  const { ordered } = pickRoute(brands, origin, now, opts);
  const annotated = ordered.map((b) => {
    const flags = audit.perBrand.get(b.name) ?? [];
    return { ...b, flags, trusted: !flags.some((f) => f.severity === "high") };
  });
  const pick = annotated.find((b) => b.reachable && b.trusted) ?? null;
  return { ordered: annotated, pick, datasetFlags: audit.dataset };
}
