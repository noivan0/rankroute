// RankRoute core: "지금 갈 수 있는 1위" = AI rank x distance x open-now.
// Pure functions, no DOM/storage, so node --test covers the decision logic
// without an API key. Places/origin are sample-labelled until real data lands.

export function haversineKm(a, b) {
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function toMin(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Open-now incl. overnight hours (close <= open wraps past midnight). */
export function isOpenNow(place, now = new Date()) {
  const open = toMin(place?.open), close = toMin(place?.close);
  if (open === null || close === null) return null; // unknown, never guessed
  const t = now.getHours() * 60 + now.getMinutes();
  return close > open ? t >= open && t < close : t >= open || t < close;
}

export function formatDistance(km) {
  return km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`;
}

/**
 * Annotate + order brands for "go now": reachable (open, within maxKm)
 * first by AI rank, then open-but-far by rank, then closed/unknown by rank.
 * `pick` is the single "지금 갈 수 있는 1위" (first reachable), or null.
 */
export function pickRoute(brands, origin, now = new Date(), { maxKm = 3 } = {}) {
  const annotated = brands.map((b) => {
    const km = b.place && origin ? haversineKm(origin, b.place) : null;
    const open = b.place ? isOpenNow(b.place, now) : null;
    const reachable = open === true && km !== null && km <= maxKm;
    return { ...b, km, open, reachable,
             tier: reachable ? 0 : open === true ? 1 : 2 };
  }).sort((a, b) => a.tier - b.tier || a.rank - b.rank);
  return { ordered: annotated, pick: annotated.find((b) => b.reachable) ?? null };
}
