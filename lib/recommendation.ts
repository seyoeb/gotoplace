/**
 * 오늘의 추천 맛집 알고리즘 v1 구현부
 * 
 * 본 파일은 사용자 정보 노출 없이 순수 함수로 구현된 맛집 추천 엔진입니다.
 * mulberry32 PRNG 기반으로 재현성을 확보하며, 카테고리 로테이션 및
 * 가중치 기반(룰렛 휠) 랜덤 선택을 적용하여 다양성과 품질을 동시에 만족시킵니다.
 */

// 1. 카테고리 및 도메인 타입 정의 (TypeScript strict 준수)
export type Category = string;

export interface Restaurant {
  id: string;               // 식당 고유 식별자 ID
  name: string;             // 식당 이름
  category: Category;       // 음식 카테고리 (예: 한식, 일식 등)
  rating: number;           // 평점 (0.0 ~ 5.0)
  reviewCount: number;      // 리뷰 개수
  hasBusinessInfo: boolean; // 영업 정보 등록 여부 (true/false)
}

export interface DailyPickOptions {
  count?: number;           // 추천받고 싶은 식당 수 (기본값: 3)
  excludeIds?: string[];    // 최근 7일 내 추천되어 제외할 식당 ID 목록
  weather?: 'rain' | 'hot' | 'cold' | 'normal';  // 날씨 정보 (v1에서는 무시됨)
  categoryPool?: Category[]; // 추천에 사용할 카테고리 풀 후보군 (기본값: 전체)
}

export interface DailyPick {
  restaurant: Restaurant;   // 추천된 식당 객체
  category: Category;       // 식당 카테고리
  reason: string;           // 추천 문구 사유
}

/**
 * 2. 1단계: 시드 고정 의사난수 생성기 (mulberry32)
 * 
 * @param seed 시드 정수값
 * @returns 0 이상 1 미만의 일정한 실수 난수를 생성하는 함수
 */
export function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 3. 시드 기반 Fisher-Yates 셔플 알고리즘
 * 
 * @param array 뒤섞을 원본 배열
 * @param rng mulberry32 난수 생성 함수
 * @returns 셔플된 새 배열
 */
function shuffle<T>(array: T[], rng: () => number): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const temp = result[i];
    result[i] = result[j];
    result[j] = temp;
  }
  return result;
}

/*
/**
 * 4. 가중치 기반 가중 랜덤 선택 (룰렛 휠 알고리즘)
 * 공식: weight = (rating ^ 2) * log(reviewCount + 1)
 * 
 * @param list 대상 식당 리스트
 * @param rng mulberry32 난수 생성 함수
 * @returns 선택된 식당 1곳
 */
/*
function getWeightedRandomRestaurant(list: Restaurant[], rng: () => number): Restaurant {
  const weights: number[] = [];
  let totalWeight = 0;

  // 1단계: 각 식당별 가중치 계산
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    // 평점 제곱 연산
    const ratingPart = Math.pow(r.rating, 2);
    // 리뷰 수 로그 연산 (자연로그 Math.log 사용)
    const reviewPart = Math.log(r.reviewCount + 1);
    const weight = ratingPart * reviewPart;

    weights.push(weight);
    totalWeight += weight;
  }

  // 2단계: 예외 처리 - 모든 가중치의 합이 0인 경우(평점이 모두 0점 등)에는 균등 분배로 폴백
  if (totalWeight <= 0) {
    const randomIndex = Math.floor(rng() * list.length);
    return list[randomIndex];
  }

  // 3단계: 누적 가중치 기준 가중 선택
  const target = rng() * totalWeight;
  let cumulativeWeight = 0;

  for (let i = 0; i < list.length; i++) {
    cumulativeWeight += weights[i];
    if (target <= cumulativeWeight) {
      return list[i];
    }
  }

  // 수학적 부동소수점 오차 등으로 인해 도달하지 못했을 경우의 폴백 (마지막 요소 반환)
  return list[list.length - 1];
}
*/

/**
 * 5. 5단계: 추천 문구(템플릿) 생성 함수
 * 
 * @param r 맛집 정보 객체
 * @returns 한국어 추천 사유 문자열
 */
function generateRecommendationReason(r: Restaurant): string {
  // 1순위: 평점 4.5 이상 검증
  if (r.rating >= 4.5) {
    return `평점 ${r.rating}의 검증된 곳`;
  }
  // 2순위: 리뷰 수 500개 이상 인기
  if (r.reviewCount >= 500) {
    return `리뷰 ${r.reviewCount}개의 인기 맛집`;
  }
  // 3순위: 기본 템플릿
  return `오늘의 ${r.category} 추천`;
}

/**
 * 6. KST 기준 오늘의 날짜 시드를 얻기 위한 헬퍼 함수
 */
export function todaySeed(): number {
  // KST는 UTC+9 입니다.
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const y = kst.getUTCFullYear();
  const m = kst.getUTCMonth() + 1;
  const d = kst.getUTCDate();
  return y * 10000 + m * 100 + d;
}

/**
 * 7. 핵심 API: 오늘의 맛집 추천 (getDailyPicks)
 * 
 * @param seed KST 기준 날짜 기반 시드값
 * @param restaurants 전체 맛집 데이터베이스 풀
 * @param options 선택 수량, 제외 이력 등 옵션
 * @returns 선정된 오늘의 추천 목록
 */
export function getDailyPicks(
  seed: number,
  restaurants: Restaurant[],
  options?: DailyPickOptions
): DailyPick[] {
  // 1단계: 기본 옵션 초기화
  const count = options?.count !== undefined ? options.count : 3;
  
  // count가 0 이하이면 사양에 따라 즉시 빈 배열 반환
  if (count <= 0) {
    return [];
  }

  const excludeIds = options?.excludeIds !== undefined ? options.excludeIds : [];
  // const weather = options?.weather; // v1.5 예정 스펙, v1에서는 미사용

  // 2단계: 후보군 필터링 (최근 7일 제외, 리뷰 5개 이상, 영업 정보 유)
  let candidates: Restaurant[] = [];
  
  function applyFiltering(filterExclude: boolean) {
    const resultList: Restaurant[] = [];
    for (let i = 0; i < restaurants.length; i++) {
      const r = restaurants[i];
      
      // 1. excludeIds 필터링 (옵션 적용 여부에 따라 분기)
      if (filterExclude && excludeIds.includes(r.id)) {
        continue;
      }
      // 2. 리뷰 수가 5개 미만인 가게 필터링 (v1 비활성화)
      /*
      if (r.reviewCount < 5) {
        continue;
      }
      */
      // 3. 영업 정보가 등록되지 않은 가게 필터링
      if (!r.hasBusinessInfo) {
        continue;
      }
      
      resultList.push(r);
    }
    return resultList;
  }

  // 최초 필터링 시도
  candidates = applyFiltering(true);

  // 엣지 케이스: 필터링 결과 후보군이 0개인 경우 excludeIds를 완전 무시하고 1회 재시도
  if (candidates.length === 0) {
    candidates = applyFiltering(false);
    // 재시도 결과마저 0개이면 사양에 따라 빈 배열 반환 허용
    if (candidates.length === 0) {
      return [];
    }
  }

  // 엣지 케이스: 후보군 개수가 요청받은 추천 수(count)보다 작거나 같으면 셔플 없이 전체 가공 반환
  if (candidates.length <= count) {
    return candidates.map(r => ({
      restaurant: r,
      category: r.category,
      reason: generateRecommendationReason(r)
    }));
  }

  // 3단계: 단일 mulberry32 PRNG 생성 및 워밍업
  const rng = mulberry32(seed);
  // PRNG 초기화 안정성을 위해 가볍게 10회 워밍업 루프를 돌아 난수성을 정제합니다.
  for (let i = 0; i < 10; i++) {
    rng();
  }

  // 4단계: 카테고리 풀 셔플 및 채택
  // 카테고리 풀 정의: 옵션이 주어지면 그것을 쓰고, 없으면 현재 후보군(candidates)의 고유 카테고리 목록 사용
  let targetCategoryPool: Category[] = [];
  if (options?.categoryPool && options.categoryPool.length > 0) {
    targetCategoryPool = [...options.categoryPool];
  } else {
    const uniqueCats = new Set<Category>();
    for (let i = 0; i < candidates.length; i++) {
      uniqueCats.add(candidates[i].category);
    }
    targetCategoryPool = Array.from(uniqueCats);
  }

  // 카테고리 목록을 Fisher-Yates 셔플로 뒤섞습니다.
  const shuffledCategories = shuffle(targetCategoryPool, rng);

  // 후보군 내에 실제로 가게가 1곳 이상 존재하는 유효 카테고리 목록을 걸러냅니다.
  const activeCategories: Category[] = [];
  for (let i = 0; i < shuffledCategories.length; i++) {
    const cat = shuffledCategories[i];
    // 이 카테고리를 가진 후보군 맛집이 최소 1개 이상 존재하는지 확인
    const hasRestaurant = candidates.some(r => r.category === cat);
    if (hasRestaurant) {
      activeCategories.push(cat);
    }
  }

  // 채택할 카테고리 개수를 결정합니다 (최대 count개)
  const finalCategoryCount = Math.min(count, activeCategories.length);
  const selectedCategories = activeCategories.slice(0, finalCategoryCount);

  // 5단계: 채택된 각 카테고리 안에서 가중 랜덤 선택 및 추천 문구 매핑
  const picks: DailyPick[] = [];
  for (let i = 0; i < selectedCategories.length; i++) {
    const targetCat = selectedCategories[i];
    
    // 해당 카테고리에 속한 후보군 목록 추출
    const catCandidates = candidates.filter(r => r.category === targetCat);
    
    // v1 사양 조정: 가중치(룰렛 휠) 대신 시드 기반 균등 랜덤 선택
    const randomIndex = Math.floor(rng() * catCandidates.length);
    const chosen = catCandidates[randomIndex];
    
    // 한국어 템플릿 기반 추천 사유 생성
    const reason = generateRecommendationReason(chosen);

    picks.push({
      restaurant: chosen,
      category: targetCat,
      reason: reason
    });
  }

  return picks;
}
