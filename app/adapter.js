// GenRank adapter. API key is server-only (official docs: never in a
// browser), so live data arrives as a weekly snapshot JSON produced by
// scripts/snapshot.mjs in CI with the secret; the page only reads
// data/<category>.json. No snapshot -> labelled sample, never fake-live.
export const CATEGORIES = ["restaurant", "cafe", "western"];
const WEEK = "2026-W52 (샘플)";
export const SAMPLE_ORIGIN = { name: "샘플 기준점 (서울시청)", lat: 37.5665, lng: 126.9780 };
const SAMPLE_BRANDS = [
  { rank: 1, name: "샘플브랜드 A", mentions: 5, of: 6, score: null, previousRank: null,
    place: { name: "샘플 지점 A", lat: 37.5700, lng: 126.9820, open: "09:00", close: "22:00" } },
  { rank: 2, name: "샘플브랜드 B", mentions: 4, of: 6, score: null, previousRank: null,
    place: { name: "샘플 지점 B", lat: 37.5620, lng: 126.9740, open: "00:00", close: "23:59" } },
  { rank: 3, name: "샘플브랜드 C", mentions: 3, of: 6, score: null, previousRank: null,
    place: { name: "샘플 지점 C", lat: 37.6000, lng: 127.0200, open: "17:00", close: "02:00" } },
];

/** Real API schema: GET /api/v2/categories/{key}/rankings?language=ko
 *  -> {category:{key,name_ko}, week_start, previous_week,
 *      methodology_version, total, rankings:[{id,slug,name,rank,score,
 *      previous_rank}]}. Throws on malformed payload (fail closed). */
export function normalizeRankings(payload, category) {
  if (!payload || !Array.isArray(payload.rankings) || !payload.week_start)
    throw new Error("malformed GenRank rankings payload");
  const brands = payload.rankings.map((r) => {
    if (!Number.isInteger(r.rank) || typeof r.name !== "string" || !r.name)
      throw new Error("malformed ranking row");
    return { rank: r.rank, name: r.name, id: r.id ?? null, slug: r.slug ?? null,
      score: Number.isFinite(r.score) ? r.score : null,
      previousRank: Number.isInteger(r.previous_rank) ? r.previous_rank : null,
      mentions: null, of: null, place: null };
  }).sort((a, b) => a.rank - b.rank);
  return { category, categoryName: payload.category?.name_ko ?? category,
    week: payload.week_start, previousWeek: payload.previous_week ?? null,
    methodology: payload.methodology_version ?? null,
    total: payload.total ?? brands.length, sample: false,
    source: "GenRank.com",
    page: `https://www.genrank.com/ko-kr/category/${payload.category?.key ?? category}`,
    brands };
}

/** Place enrichment seam: real place/open-hours data joins by brand name;
 *  absent data stays null (unknown, never guessed) so pick stays honest. */
export function attachPlaces(brands, placesByName = {}) {
  return brands.map((b) => ({ ...b, place: placesByName[b.name] ?? b.place ?? null }));
}

function defaultStorage() {
  try { return typeof localStorage !== "undefined" ? localStorage : null; }
  catch { return null; }
}

export async function fetchRankings(category, storage = defaultStorage(),
    fetchImpl = typeof fetch !== "undefined" ? fetch : null) {
  if (!CATEGORIES.includes(category)) throw new Error(`unknown category: ${category}`);
  if (fetchImpl) {
    try {
      const res = await fetchImpl(`data/${category}.json`, { cache: "no-cache" });
      if (res.ok) {
        const snap = await res.json();
        const data = snap?.rankings ? normalizeRankings(snap, category) : snap;
        if (data && data.sample === false && Array.isArray(data.brands)) {
          try { storage?.setItem(`rankroute:${category}:${data.week}`,
            JSON.stringify(data)); } catch {}
          return data;
        }
      }
    } catch { /* snapshot absent -> labelled sample below */ }
  }
  const cacheKey = `rankroute:${category}:${WEEK}`;
  try { const hit = storage?.getItem(cacheKey); if (hit) return JSON.parse(hit); }
  catch {}
  const data = { category, week: WEEK, sample: true, source: "GenRank.com",
    page: `https://www.genrank.com/ko-kr/category/${category}`,
    brands: SAMPLE_BRANDS };
  try { storage?.setItem(cacheKey, JSON.stringify(data)); } catch {}
  return data;
}
export function routeLinks(brandName) {
  const q = encodeURIComponent(brandName);
  return { map: `https://map.naver.com/p/search/${q}`,
           kakao: `https://map.kakao.com/?q=${q}` };
}
export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
