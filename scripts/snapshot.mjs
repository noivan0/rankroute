// CI-only weekly snapshot. Key from secret env, never printed/committed.
// Fixed real category keys verified 2026-12-29 via /categories search:
// 외식 프랜차이즈 / 카페 및 베이커리 / 양식당 (치킨·피자 단독 카테고리 없음).
import { writeFileSync, mkdirSync } from "node:fs";
const key = process.env.GENRANK_API_KEY;
if (!key) { console.error("GENRANK_API_KEY missing"); process.exit(1); }
const H = { Authorization: `Bearer ${key}` };
mkdirSync(new URL("../app/data/", import.meta.url), { recursive: true });
for (const [cat, apiKey] of [["restaurant","services-restaurant-brands"],
    ["cafe","places-cafes"],["western","places-dining-western"]]) {
  const r = await fetch(`https://www.genrank.com/api/v2/categories/${apiKey}/rankings?language=ko&limit=10`, { headers: H });
  if (!r.ok) throw new Error(`${r.status} ${apiKey}`);
  const data = await r.json();
  writeFileSync(new URL(`../app/data/${cat}.json`, import.meta.url), JSON.stringify(data));
  console.log(cat, apiKey, data.week_start, data.rankings.length, data.rankings[0].name);
}
