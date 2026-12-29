import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeRankings, attachPlaces, fetchRankings } from "./adapter.js";
import { gatedPick } from "./integrity.js";
// Real schema fixture (shape from official API docs; values synthetic).
const payload = { category:{key:"food-chicken",name_ko:"치킨"}, week_start:"2026-12-20",
  previous_week:"2026-12-13", methodology_version:"7.2", total:2,
  rankings:[{id:"1",slug:"a",name:"브랜드A",rank:1,score:663.5,previous_rank:3},
            {id:"2",slug:"b",name:"브랜드B",rank:2,score:500,previous_rank:null}] };
test("normalize real schema, fail closed on malformed", () => {
  const d = normalizeRankings(payload, "restaurant");
  assert.equal(d.sample,false); assert.equal(d.week,"2026-12-20");
  assert.equal(d.brands[0].previousRank,3); assert.equal(d.brands[0].place,null);
  assert.throws(()=>normalizeRankings({rankings:"x"},"restaurant"),/malformed/);
  assert.throws(()=>normalizeRankings({week_start:"w",rankings:[{rank:"1",name:"x"}]},"restaurant"),/malformed/);
});
test("real brands without place data: gatedPick honest null, places join enables pick", () => {
  const d = normalizeRankings(payload,"restaurant");
  assert.equal(gatedPick(d.brands,{lat:37.5665,lng:126.978},new Date(2026,11,29,12)).pick,null);
  const joined = attachPlaces(d.brands,{"브랜드A":{lat:37.57,lng:126.982,open:"09:00",close:"22:00"}});
  assert.equal(gatedPick(joined,{lat:37.5665,lng:126.978},new Date(2026,11,29,12)).pick.name,"브랜드A");
});
test("score inversion flagged high", () => {
  const bad = normalizeRankings({...payload,rankings:[
    {name:"A",rank:1,score:10,previous_rank:null},{name:"B",rank:2,score:99,previous_rank:null}]},"restaurant");
  const {ordered} = gatedPick(bad.brands,null,new Date());
  assert.ok(ordered[0].flags.some(f=>f.code==="rank_score_inversion"));
});
test("fetchRankings prefers live snapshot, falls back labelled sample", async () => {
  const live = await fetchRankings("restaurant",null,async()=>({ok:true,json:async()=>payload}));
  assert.equal(live.sample,false);
  const fb = await fetchRankings("restaurant",null,async()=>({ok:false}));
  assert.equal(fb.sample,true);
});
