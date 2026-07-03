---
name: recommendation-logic
description: 오늘의 추천(daily picks) 알고리즘 v1 명세. lib/recommendation.ts, scripts/test-daily-pick.ts, daily_picks 테이블 등 추천 로직 관련 코드를 작성·수정·리뷰·테스트할 때 반드시 이 명세를 참조한다.
---

# 오늘의 추천 알고리즘 v1 명세

## 목표

매일 자정(KST)에 "오늘의 추천" 맛집 3~5곳을 선정한다. 반드시 만족해야 하는 성질:

1. **재현성**: 같은 시드 + 같은 입력 → 항상 같은 결과
2. **일별 변화**: 날짜가 바뀌면 결과도 바뀐다
3. **중복 방지**: 최근 7일 내 추천된 곳은 다시 나오지 않는다
4. **다양성**: 한 번의 결과 안에 같은 카테고리가 2곳 이상 나오지 않는다

## 시드 규칙 (중요)

- 시드 = **KST 기준** 날짜를 `YYYYMMDD` 정수로 변환한 값 (예: 20260702)
- **UTC 사용 금지.** UTC로 날짜를 만들면 한국 시간 오전 9시에 추천이 바뀌는 버그가 발생한다.
- 추천 로직 내부에서 `Math.random()`, `Date.now()`, `crypto.getRandomValues()` **사용 금지.** 모든 난수는 시드 기반 PRNG에서만 나와야 한다.
- 테스트 시에는 임의의 시드를 주입할 수 있어야 한다.

```typescript
// KST 기준 오늘 시드 생성
function todaySeed(): number {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = kst.getUTCMonth() + 1;
  const d = kst.getUTCDate();
  return y * 10000 + m * 100 + d;
}
```

## 함수 시그니처

```typescript
// lib/recommendation.ts

export interface DailyPickOptions {
  count?: number;              // 기본 3
  excludeIds?: string[];       // 최근 7일 추천 이력 (daily_picks 테이블에서 조회)
  weather?: 'rain' | 'hot' | 'cold' | 'normal';  // v1.5에서 사용, v1은 무시
  categoryPool?: Category[];   // 기본: 전체 카테고리
}

export interface DailyPick {
  restaurant: Restaurant;
  category: Category;
  reason: string;              // 추천 문구
}

export function getDailyPicks(
  seed: number,
  restaurants: Restaurant[],
  options?: DailyPickOptions
): DailyPick[]
```

- `getDailyPicks`는 **순수 함수**여야 한다. DB 조회, fetch, 시간 조회 등 부수효과 금지. 데이터 로딩은 호출부(서버 라우트/크론)에서 수행해 인자로 넘긴다.

## 알고리즘 5단계

### 1단계: 시드 고정 PRNG 생성 (mulberry32)

```typescript
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
```

- 하나의 `getDailyPicks` 호출 안에서 PRNG 인스턴스는 **1개만** 생성하고, 셔플·선택에 모두 같은 인스턴스를 사용한다.

### 2단계: 후보 필터링

다음을 후보에서 제외한다 (순서대로):

1. `excludeIds`에 포함된 가게 (최근 7일 추천 이력)
2. 리뷰 수가 최소 기준(기본 5개) 미만인 가게 (**★ v1 시점에서는 비활성화하며 제외하지 않음**)
3. 영업 정보가 없는 가게

### 3단계: 카테고리 로테이션 (다양성 강제)

랜덤에만 맡기면 같은 카테고리가 몰릴 수 있으므로, **먼저 카테고리를 뽑고 그 안에서 가게를 뽑는 2단 구조**를 사용한다:

1. `categoryPool`을 PRNG로 Fisher–Yates 셔플한다
2. 앞에서부터 순서대로 카테고리를 확인하며, **후보 가게가 1곳 이상 있는 카테고리만** 채택한다
3. `count`개 카테고리가 채워질 때까지 진행한다
4. 결과: count=3이면 반드시 서로 다른 3개 카테고리

### 4단계: 카테고리 내 가중 랜덤 선택 (룰렛 휠)

**★ v1 시점에는 rating/reviewCount 데이터가 없으므로 가중 랜덤은 작동하지 않으며, 시드 기반 균등 랜덤(Uniform Random)이 기본 동작입니다.** (아래 가중치 로직은 v1.5 이상에서 활성화 예정)

각 카테고리 안에서 가게 1곳을 가중 랜덤으로 선택한다:

```typescript
weight = Math.pow(rating, 2) * Math.log(reviewCount + 1)
```

- `rating ** 2`: 평점 4.5와 3.5의 차이를 벌린다
- `log(reviewCount + 1)`: 리뷰 많은 곳을 우대하되 1000개 vs 2000개 차이는 완만하게
- 구현: 누적 가중치 배열을 만들고 `rng() * totalWeight` 값이 속하는 구간의 가게를 선택
- 모든 가중치가 0이면(rating이 전부 0 등) 균등 랜덤으로 폴백한다

### 5단계: 추천 문구 생성 (템플릿 기반)

v1은 템플릿으로 충분하다:

- 기본: `"오늘의 {카테고리} 추천"`
- rating >= 4.5: `"평점 {rating}의 검증된 곳"`
- reviewCount >= 500: `"리뷰 {reviewCount}개의 인기 맛집"`
- 조건이 겹치면 위에서 아래 순서로 첫 번째 매칭 사용
- (단, v1 시점에 rating/reviewCount 데이터가 아직 인입되지 않은 식당은 기본 템플릿 문구를 사용합니다.)

v1.5(날씨 연동) 예정 사항: `weather === 'rain'`이면 국물 카테고리 가중치 ×1.5 + `"비 오는 날엔 뜨끈한 {메뉴}"` 문구. v1에서는 `weather` 옵션을 받되 무시한다.

## 엣지 케이스 (반드시 처리)

| 상황 | 처리 |
|---|---|
| 필터링 후 후보가 count보다 적음 | 있는 만큼만 반환. **빈 배열 금지.** 0곳이면 excludeIds를 무시하고 1회 재시도 |
| excludeIds 무시 후에도 0곳 | 빈 배열 반환 허용 (호출부에서 폴백 UI 처리) |
| 특정 카테고리에 후보 가게 0곳 | 그 카테고리를 스킵하고 셔플 순서상 다음 카테고리로 대체 |
| 채택 가능한 카테고리 수 < count | 채워진 만큼만 반환 |
| 시드 미지정 | 호출부에서 `todaySeed()`(KST 기준)로 생성해 넘긴다. 라이브러리 내부에서 기본값 생성 금지 |
| 전 가게 평점 동일 | `log(reviewCount + 1)` 가중치가 tie-breaker 역할 |
| count가 0 이하 또는 미지정 | 미지정이면 3, 0 이하이면 빈 배열 반환 |

## 테스트 통과 기준 (/daily-pick-test 워크플로와 동일)

1. **재현성**: 시드 42로 2회 실행 시 결과가 완전히 동일
2. **다양성**: 시드 1~10 실행 시 같은 맛집이 4회 이상 등장하지 않음
3. **카테고리 중복 없음**: 한 실행 결과 안에 동일 카테고리 2곳 이상 없음
4. **엣지 케이스**: excludeIds에 전체의 90%를 넣어도 빈 배열이 아님, 후보 2곳 + count=3 요청 시 2곳 반환

## 금지 사항

- `Math.random()`, `Date.now()` 등 비결정적 API를 추천 로직 내부에서 사용
- UTC 기준 날짜로 시드 생성
- 테스트를 통과시키기 위해 테스트 조건을 완화하거나 명세를 수정하는 행위 (명세 변경은 사용자 승인 필요)
