/**
 * 맛집 추천 v1 스펙 검증 테스트 CLI 스크립트
 * 
 * v1 명세에서 정의한 Restaurant 스키마와 DailyPickOptions 스펙에 맞추어
 * 의사 데이터셋을 구성하고, 다양한 테스트 플로우를 실행합니다.
 * 
 * 실행 예:
 *   npx tsx scripts/test-daily-pick.ts --seed=42
 */

import { getDailyPicks, Restaurant } from '../lib/recommendation';

// 1. 맛집 더미 데이터셋 구성 (총 25개)
// 후보 필터링 조건(리뷰 5개 이상, 영업 정보 유) 검증을 위한 비정상 케이스도 포함합니다.
const dummyRestaurants: Restaurant[] = [
  // 1-1. 한식 카테고리
  { id: 'KR1', name: '김밥천국', category: '한식', rating: 3.5, reviewCount: 120, hasBusinessInfo: true },
  { id: 'KR2', name: '평양면옥', category: '한식', rating: 4.6, reviewCount: 650, hasBusinessInfo: true },
  { id: 'KR3', name: '하동관', category: '한식', rating: 4.3, reviewCount: 520, hasBusinessInfo: true },
  { id: 'KR4', name: '신전떡볶이', category: '한식', rating: 4.1, reviewCount: 45, hasBusinessInfo: true },
  { id: 'KR5', name: '비정상한식', category: '한식', rating: 4.8, reviewCount: 3, hasBusinessInfo: true },
  { id: 'KR6', name: '설렁탕집', category: '한식', rating: 3.9, reviewCount: 90, hasBusinessInfo: true },
  { id: 'KR7', name: '불고기하우스', category: '한식', rating: 4.2, reviewCount: 110, hasBusinessInfo: true },

  // 1-2. 중식 카테고리
  { id: 'CN1', name: '백리향', category: '중식', rating: 4.7, reviewCount: 780, hasBusinessInfo: true },
  { id: 'CN2', name: '홍콩반점', category: '중식', rating: 3.9, reviewCount: 220, hasBusinessInfo: true },
  { id: 'CN3', name: '마라쿵방', category: '중식', rating: 4.2, reviewCount: 95, hasBusinessInfo: true },
  { id: 'CN4', name: '비정상중식', category: '중식', rating: 4.5, reviewCount: 80, hasBusinessInfo: false },
  { id: 'CN5', name: '마라샹궈왕', category: '중식', rating: 4.1, reviewCount: 130, hasBusinessInfo: true },
  { id: 'CN6', name: '짜장나라', category: '중식', rating: 3.8, reviewCount: 75, hasBusinessInfo: true },
  { id: 'CN7', name: '탕수육하우스', category: '중식', rating: 4.0, reviewCount: 50, hasBusinessInfo: true },
  { id: 'CN8', name: '마라룽샤집', category: '중식', rating: 4.3, reviewCount: 160, hasBusinessInfo: true },
  { id: 'CN9', name: '짜장천국', category: '중식', rating: 3.7, reviewCount: 65, hasBusinessInfo: true },

  // 1-3. 일식 카테고리
  { id: 'JP1', name: '초밥왕', category: '일식', rating: 4.4, reviewCount: 150, hasBusinessInfo: true },
  { id: 'JP2', name: '돈카츠마스터', category: '일식', rating: 4.8, reviewCount: 340, hasBusinessInfo: true },
  { id: 'JP3', name: '아오리라멘', category: '일식', rating: 3.8, reviewCount: 88, hasBusinessInfo: true },
  { id: 'JP4', name: '겐로쿠우동', category: '일식', rating: 4.2, reviewCount: 210, hasBusinessInfo: true },
  { id: 'JP5', name: '비정상일식', category: '일식', rating: 4.0, reviewCount: 0, hasBusinessInfo: true },
  { id: 'JP6', name: '돈카츠야', category: '일식', rating: 4.7, reviewCount: 400, hasBusinessInfo: true },
  { id: 'JP7', name: '라멘월드', category: '일식', rating: 4.1, reviewCount: 95, hasBusinessInfo: true },
  { id: 'JP8', name: '우동천재', category: '일식', rating: 4.3, reviewCount: 105, hasBusinessInfo: true },

  // 1-4. 양식 카테고리
  { id: 'W1', name: '롤링파스타', category: '양식', rating: 4.0, reviewCount: 350, hasBusinessInfo: true },
  { id: 'W2', name: '빕스', category: '양식', rating: 4.5, reviewCount: 600, hasBusinessInfo: true },
  { id: 'W3', name: '피자알볼로', category: '양식', rating: 4.3, reviewCount: 190, hasBusinessInfo: true },
  { id: 'W4', name: '비정상양식', category: '양식', rating: 4.2, reviewCount: 120, hasBusinessInfo: false },
  { id: 'W5', name: '아웃백', category: '양식', rating: 4.6, reviewCount: 450, hasBusinessInfo: true },
  { id: 'W6', name: '서가앤쿡', category: '양식', rating: 4.2, reviewCount: 180, hasBusinessInfo: true },

  // 1-5. 카페 카테고리
  { id: 'CF1', name: '스타벅스', category: '카페', rating: 4.2, reviewCount: 1500, hasBusinessInfo: true },
  { id: 'CF2', name: '이디야', category: '카페', rating: 3.7, reviewCount: 310, hasBusinessInfo: true },
  { id: 'CF3', name: '투썸플레이스', category: '카페', rating: 4.1, reviewCount: 580, hasBusinessInfo: true },
  { id: 'CF4', name: '블루보틀', category: '카페', rating: 4.6, reviewCount: 420, hasBusinessInfo: true },
  { id: 'CF5', name: '폴바셋', category: '카페', rating: 4.4, reviewCount: 270, hasBusinessInfo: true },
  { id: 'CF6', name: '비정상카페', category: '카페', rating: 4.5, reviewCount: 4, hasBusinessInfo: true },
  { id: 'CF7', name: '파스쿠찌', category: '카페', rating: 4.0, reviewCount: 180, hasBusinessInfo: true },
  { id: 'CF8', name: '할리스', category: '카페', rating: 4.1, reviewCount: 200, hasBusinessInfo: true }
];

// 2. 메인 CLI 컨트롤러
function main() {
  const args = process.argv.slice(2);

  // CLI 옵션 파싱
  const seedArg = args.find(arg => arg.startsWith('--seed='));
  const testEdge1 = args.includes('--test-edge-1'); // excludeIds 90% 제외
  const testEdge2 = args.includes('--test-edge-2'); // 후보 2곳, count 3 요청
  const testEdge3 = args.includes('--test-edge-3'); // count 0 이하 테스트
  const testEdge4 = args.includes('--test-edge-4'); // 후보가 0곳이 되어 excludeIds 무시 재시도 동작 테스트

  let seed = 42;
  if (seedArg) {
    const value = parseInt(seedArg.split('=')[1], 10);
    if (!isNaN(value)) {
      seed = value;
    }
  }

  // 엣지 케이스 1: 유효 후보의 90%를 제외 목록에 넣고 실행
  if (testEdge1) {
    // 유효한 전체 후보군 ID 리스트 구하기
    const validIds = dummyRestaurants
      .filter(r => r.hasBusinessInfo)
      .map(r => r.id);
    
    // 유효 후보들의 90% 개수 구하기
    const ninetyPercentCount = Math.floor(validIds.length * 0.9);
    // 앞에서부터 90%에 해당하는 ID들을 제외 대상 리스트로 설정
    const excludeIds = validIds.slice(0, ninetyPercentCount);

    const result = getDailyPicks(seed, dummyRestaurants, { count: 3, excludeIds });
    console.log(JSON.stringify({
      testType: 'Edge Case 1 (Exclude 90%)',
      seed,
      totalValidCount: validIds.length,
      excludeCount: excludeIds.length,
      resultCount: result.length,
      result
    }, null, 2));
    return;
  }

  // 엣지 케이스 2: 후보가 딱 2곳만 남은 상태에서 count=3 요청
  if (testEdge2) {
    const smallCandidates = [
      dummyRestaurants[0], // KR1 (유효)
      dummyRestaurants[1]  // KR2 (유효)
    ];
    const result = getDailyPicks(seed, smallCandidates, { count: 3 });
    console.log(JSON.stringify({
      testType: 'Edge Case 2 (Candidates=2, Count=3)',
      seed,
      candidateCount: smallCandidates.length,
      resultCount: result.length,
      result
    }, null, 2));
    return;
  }

  // 엣지 케이스 3: count가 0 이하일 때의 예외 처리
  if (testEdge3) {
    const result = getDailyPicks(seed, dummyRestaurants, { count: 0 });
    console.log(JSON.stringify({
      testType: 'Edge Case 3 (Count=0)',
      seed,
      resultCount: result.length,
      result
    }, null, 2));
    return;
  }

  // 엣지 케이스 4: excludeIds로 모든 유효 후보를 차단해 후보가 0곳이 될 때, excludeIds 무시 재시도 검증
  if (testEdge4) {
    // 모든 맛집의 ID를 제외 목록에 넣습니다.
    const allIds = dummyRestaurants.map(r => r.id);
    const result = getDailyPicks(seed, dummyRestaurants, { count: 3, excludeIds: allIds });
    console.log(JSON.stringify({
      testType: 'Edge Case 4 (0 Candidates -> Exclude Ignore Retry)',
      seed,
      excludeCount: allIds.length,
      resultCount: result.length,
      result
    }, null, 2));
    return;
  }

  // 기본 테스트 (3개 추천)
  const result = getDailyPicks(seed, dummyRestaurants, { count: 3 });
  console.log(JSON.stringify({
    testType: 'Standard Recommendation v1',
    seed,
    resultCount: result.length,
    result
  }, null, 2));
}

main();
