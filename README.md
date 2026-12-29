# RankRoute — AI가 뽑은 1위, 지금 내 근처에서

GenRank 개발·영상 공모전 2027 개발 트랙 제출 작품 (참가번호 0110).

## 무엇인지
GenRank.com의 AI 추천 순위를 지도·거리·영업시간과 결합해, "이번 주 AI가
뽑은 1위"가 아니라 **"지금 내가 실제로 갈 수 있는 1위"**를 보여주는
결정 순간 서비스다. 추천 전에 순위·거리 무결성을 감사해(탐지기 10종),
조작·왜곡이 의심되는 브랜드는 표시하되 추천(pick)에서는 제외한다.

- 순위 × 거리(haversine) × 영업중(야간영업 포함, 미확인 시 추정 금지)
- 무결성 게이트: 순위 순열·추천수 범위·순위-추천 역전·전주 급변·좌표
  이상·거리 왜곡 등 10종 탐지, 고위험 브랜드 pick 제외 + 사유 표기
- 화면에 출처 "GenRank.com" + 측정 주 상시 표기, 데이터마다 GenRank
  페이지 링크. AI 추천 순위는 품질·판매 순위가 아님을 명시.

## 실행 방법
정적 파일이라 빌드가 없다.

```bash
cd app && python3 -m http.server 8000
# http://localhost:8000
```

테스트 (Node 내장 러너):

```bash
cd app && node --test route.test.mjs integrity.test.mjs adapter.test.mjs   # 13/13 PASS
node bench_integrity.mjs   # 탐지기 10종 recall, 청정 오탐 0/2000
```

## 쓴 API 경로
- 공식 문서상 API 키는 서버 전용(브라우저 금지)이라, CI
  (`scripts/snapshot.mjs`, 시크릿 env)에서 주 1회
  `GET /api/v2/categories/{key}/rankings?language=ko&limit=10`를 호출해
  `app/data/{restaurant,cafe,western}.json` 스냅샷을 만들고, 화면은
  스냅샷만 읽는다. 실 카테고리: 외식 프랜차이즈·카페 및 베이커리·양식당
  (치킨·피자 단독 카테고리 없음, 2026-12-29 실측). 스냅샷이 없으면
  "샘플 데이터"로 명시한 폴백만 보여준다.
- 2026-12-29 실데이터: 측정 주 2026-12-27, 외식 1위 맘스터치,
  카페 1위 컴포즈커피, 양식당 1위 애슐리 퀸즈 (각 상위 10).
- 지점·영업시간 데이터가 연결되기 전에는 pick을 확정하지 않는다
  (정직한 null + 지도 검색 링크). `attachPlaces`가 결합 지점이다.
- 지도 링크는 네이버지도·카카오맵 검색 URL로 연결한다 (키 불필요).

## 구조
- `app/index.html` — 화면 (카테고리 선택 → 순위 카드 + 지금 갈 수 있는 1위)
- `app/route.js` — 거리·영업중·pick 핵심 로직
- `app/integrity.js` — 무결성 탐지기 10종 + gatedPick
- `app/adapter.js` — GenRank 데이터 어댑터·캐시·링크·이스케이프
- `app/*.test.mjs`, `app/bench_integrity.mjs` — 테스트·벤치 증거

## AI 도구·자산 출처
AI 코딩 도구로 개발했으며, 순위 데이터의 출처는 GenRank.com이다.
타인 자산은 사용하지 않았다.
