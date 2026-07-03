import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getDailyPicks } from '@/../lib/recommendation';

// 1. Supabase Client 생성 (서버 전용 서비스 롤 키 사용하여 RLS 우회 권한 획득)
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

// DB 클라이언트 인스턴스 싱글톤 화
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * 오늘의 추천 맛집 선정 배치 크론 API 핸들러 (KST 자정 주기적 호출)
 * 
 * 카카오 로컬 캐시 데이터베이스를 활용하여 최근 7일간 추천된 식당을 제하고
 * 오늘 자에 매칭되는 시드 난수 기반 3곳의 맛집을 선정해 daily_picks에 적재합니다.
 */
export async function GET(request: Request) {
  // 1단계: Vercel Cron Secret 보안 헤더 검증
  const authHeader = request.headers.get('Authorization');
  const cronSecret = process.env.CRON_SECRET;
  
  const isDevelopment = process.env.NODE_ENV === 'development';

  if (!isDevelopment && cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { error: '허가되지 않은 접근입니다. CRON_SECRET 인증에 실패했습니다.' },
      { status: 401 }
    );
  }

  try {
    // 2단계: KST(한국 표준시) 기준 오늘 날짜 구하기
    const kstOffset = 9 * 60 * 60 * 1000;
    const kstDate = new Date(Date.now() + kstOffset);
    const y = kstDate.getUTCFullYear();
    const m = String(kstDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(kstDate.getUTCDate()).padStart(2, '0');
    
    // DB 조회용 날짜 문자열 (YYYY-MM-DD)
    const pickDateStr = `${y}-${m}-${d}`;
    // 추천 시드용 YYYYMMDD 정수값
    const seed = y * 10000 + parseInt(m, 10) * 100 + parseInt(d, 10);

    console.log(`[Cron Run] 자정 배치 구동 시작. 날짜: ${pickDateStr}, 시드: ${seed}`);

    // 3단계: 당일 이미 생성된 추천 정보가 존재하는지 중복 검사
    const { data: existingPicks, error: checkError } = await supabase
      .from('daily_picks')
      .select('id')
      .eq('pick_date', pickDateStr);

    if (checkError) {
      throw new Error(`기존 추천이력 확인 실패: ${checkError.message}`);
    }

    if (existingPicks && existingPicks.length > 0) {
      console.log(`[Cron Skip] 오늘(${pickDateStr})에 대한 추천 레코드가 이미 DB에 존재합니다.`);
      return NextResponse.json({
        message: '오늘에 해당하는 추천이 이미 생성되어 있습니다.',
        date: pickDateStr,
        picksCount: existingPicks.length,
      });
    }

    // 4단계: restaurants 테이블 내 후보 식당 검사 및 콜드 스타트 폴백 조치
    const { data: dbRestaurants, error: fetchRestError } = await supabase
      .from('restaurants')
      .select('*');

    if (fetchRestError) {
      throw new Error(`후보 식당 조회 실패: ${fetchRestError.message}`);
    }

    let candidates = dbRestaurants || [];

    // 만약 DB 후보군 테이블이 비어있는 비상 상황(콜드 스타트)인 경우,
    // 부산 서면 좌표 근처의 맛집 데이터를 외부 카카오 API에서 실시간 동기화하여 restaurants에Upsert 적재합니다.
    if (candidates.length < 5) {
      console.log('[Cron Warning] 후보 맛집 DB가 비어 있습니다. 카카오 Local API 동기화를 진행합니다.');
      
      const defaultX = '129.0596'; // 서면 경도
      const defaultY = '35.1585';  // 서면 위도
      const kakaoApiKey = process.env.KAKAO_REST_API_KEY;

      if (!kakaoApiKey) {
        throw new Error('카카오 로컬 조회를 위한 KAKAO_REST_API_KEY 환경변수가 설정되지 않았습니다.');
      }

      // 음식점(FD6) 및 카페(CE7) 카테고리 병렬 비동기 조회
      const headers = { Authorization: `KakaoAK ${kakaoApiKey}` };
      const fd6Url = `https://dapi.kakao.com/v2/local/search/category.json?category_group_code=FD6&x=${defaultX}&y=${defaultY}&radius=1000`;
      const ce7Url = `https://dapi.kakao.com/v2/local/search/category.json?category_group_code=CE7&x=${defaultX}&y=${defaultY}&radius=1000`;

      const [fd6Res, ce7Res] = await Promise.all([
        fetch(fd6Url, { headers }),
        fetch(ce7Url, { headers }),
      ]);

      if (fd6Res.ok && ce7Res.ok) {
        const [fd6Data, ce7Data] = await Promise.all([fd6Res.json(), ce7Res.json()]);
        const mergedDocs = [...(fd6Data.documents || []), ...(ce7Data.documents || [])];

        interface KakaoDoc {
          id: string;
          place_name: string;
          category_name: string;
          x: string;
          y: string;
          road_address_name?: string;
          address_name: string;
          place_url: string;
        }

        // DB 규격에 맞춰 맵핑
        const upsertRows = mergedDocs.map((doc: KakaoDoc) => ({
          id: doc.id,
          name: doc.place_name,
          category: doc.category_name.includes('카페') ? '카페' : '음식점', // 간이 분류 설정
          rating: 0,
          review_count: 0,
          has_business_info: true,
          latitude: parseFloat(doc.y),
          longitude: parseFloat(doc.x),
          address: doc.road_address_name || doc.address_name,
          place_url: doc.place_url,
        }));

        if (upsertRows.length > 0) {
          const { error: upsertError } = await supabase
            .from('restaurants')
            .upsert(upsertRows, { onConflict: 'id' });

          if (upsertError) {
            console.error('[Cron Error] restaurants 동기화 실패:', upsertError.message);
          } else {
            console.log(`[Cron Sync Done] ${upsertRows.length}개의 맛집 정보를 DB에 캐시 적재 완료했습니다.`);
            candidates = upsertRows as unknown as typeof candidates;
          }
        }
      }
    }

    // 최종 후보가 0개면 더 진행할 수 없음
    if (candidates.length === 0) {
      return NextResponse.json(
        { error: '알고리즘 후보로 활용할 수 있는 식당 캐시 데이터가 존재하지 않습니다.' },
        { status: 400 }
      );
    }

    // 5단계: 최근 7일 내 추천 이력 ID 목록(excludeIds) 구하기
    // 7일 전 날짜 문자열 계산
    const sevenDaysAgo = new Date(kstDate.getTime() - 7 * 24 * 60 * 60 * 1000);
    const prevY = sevenDaysAgo.getUTCFullYear();
    const prevM = String(sevenDaysAgo.getUTCMonth() + 1).padStart(2, '0');
    const prevD = String(sevenDaysAgo.getUTCDate()).padStart(2, '0');
    const sevenDaysAgoStr = `${prevY}-${prevM}-${prevD}`;

    const { data: recentPicks, error: recentError } = await supabase
      .from('daily_picks')
      .select('restaurant_id')
      .gte('pick_date', sevenDaysAgoStr);

    if (recentError) {
      throw new Error(`최근 추천이력 로드 실패: ${recentError.message}`);
    }

    const excludeIds = recentPicks ? recentPicks.map(p => p.restaurant_id) : [];

    // 6단계: recommendation 알고리즘 코어 구동 (순수 함수 getDailyPicks 호출)
    // 맵핑 규격 통일: DB 행 구조를 getDailyPicks가 요구하는 Restaurant 인터페이스 타입으로 변환
    const mappedInputRestaurants = candidates.map(r => ({
      id: r.id,
      name: r.name,
      category: r.category,
      rating: Number(r.rating || 0),
      reviewCount: Number(r.review_count || 0),
      hasBusinessInfo: Boolean(r.has_business_info),
    }));

    const picks = getDailyPicks(seed, mappedInputRestaurants, {
      count: 3,
      excludeIds,
    });

    if (picks.length === 0) {
      throw new Error('추천 알고리즘 연산 결과 맛집이 선정되지 않았습니다.');
    }

    // 7단계: 선정 결과를 daily_picks 테이블에 인서트
    const insertRows = picks.map(p => ({
      pick_date: pickDateStr,
      restaurant_id: p.restaurant.id,
      reason: p.reason,
    }));

    const { error: insertError } = await supabase
      .from('daily_picks')
      .insert(insertRows);

    if (insertError) {
      throw new Error(`daily_picks 저장 실패: ${insertError.message}`);
    }

    console.log(`[Cron Success] ${insertRows.length}개의 맛집 추천 이력을 저장했습니다.`);

    return NextResponse.json({
      success: true,
      date: pickDateStr,
      picks: picks.map(p => ({
        id: p.restaurant.id,
        name: p.restaurant.name,
        category: p.category,
        reason: p.reason,
      })),
    });

  } catch (error: unknown) {
    console.error('[Cron Exception Error]:', error);
    const errorMessage = error instanceof Error ? error.message : '알 수 없는 에러';
    return NextResponse.json(
      { error: '배치 추천 연산 수행 중 서버 예외가 발생했습니다.', message: errorMessage },
      { status: 500 }
    );
  }
}
