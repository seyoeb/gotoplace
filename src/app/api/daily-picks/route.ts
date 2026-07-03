import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getDailyPicks } from '@/../lib/recommendation';

interface DbRestaurantRow {
  id: string;
  name: string;
  category: string;
  rating: number;
  review_count: number;
  has_business_info: boolean;
  latitude: number;
  longitude: number;
  address: string;
  place_url: string;
}

interface DbPickJoinRow {
  id: string;
  pick_date: string;
  reason: string;
  restaurants: DbRestaurantRow | DbRestaurantRow[];
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * 오늘의 맛집 추천 조회 API 핸들러
 * 
 * DB 상에 오늘 날짜의 추천 데이터가 존재하면 즉시 조회해 반환하고,
 * 아직 생성되지 않았다면 즉석에서 오늘의 추천 알고리즘을 수행하여 DB에 캐싱하고 반환(폴백)합니다.
 */
export async function GET() {
  try {
    // 1단계: KST 한국 표준시 기준 오늘 날짜 문자열(YYYY-MM-DD) 획득
    const kstOffset = 9 * 60 * 60 * 1000;
    const kstDate = new Date(Date.now() + kstOffset);
    const y = kstDate.getUTCFullYear();
    const m = String(kstDate.getUTCMonth() + 1).padStart(2, '0');
    const d = String(kstDate.getUTCDate()).padStart(2, '0');
    const pickDateStr = `${y}-${m}-${d}`;
    const seed = y * 10000 + parseInt(m, 10) * 100 + parseInt(d, 10);

    // 2단계: DB 조회 (식당 상세 테이블 restaurants 와 조인)
    const { data: dbPicks, error: queryError } = await supabase
      .from('daily_picks')
      .select(`
        id,
        pick_date,
        reason,
        restaurants (
          id,
          name,
          category,
          rating,
          review_count,
          has_business_info,
          latitude,
          longitude,
          address,
          place_url
        )
      `)
      .eq('pick_date', pickDateStr);

    if (queryError) {
      throw new Error(`daily_picks 조회 중 에러 발생: ${queryError.message}`);
    }

    // 3단계: 조회 결과가 존재하면 가공하여 리포트 리턴
    if (dbPicks && dbPicks.length > 0) {
      console.log(`[DailyPicks API] 오늘 날짜(${pickDateStr})의 데이터를 DB에서 정상 조회 완료했습니다.`);
      
      const formattedPicks = dbPicks.map((pick: DbPickJoinRow) => {
        const rest = Array.isArray(pick.restaurants) ? pick.restaurants[0] : pick.restaurants;
        return {
          id: pick.id,
          pickDate: pick.pick_date,
          reason: pick.reason,
          restaurant: {
            id: rest?.id || '',
            name: rest?.name || '',
            category: rest?.category || '',
            rating: Number(rest?.rating || 0),
            reviewCount: Number(rest?.review_count || 0),
            hasBusinessInfo: Boolean(rest?.has_business_info),
            latitude: Number(rest?.latitude || 0),
            longitude: Number(rest?.longitude || 0),
            address: rest?.address || '',
            placeUrl: rest?.place_url || '',
          },
        };
      });

      return NextResponse.json({
        success: true,
        source: 'database',
        date: pickDateStr,
        picks: formattedPicks,
      });
    }

    // 4단계: [즉시 생성 폴백] 오늘 날짜 추천 데이터가 없을 때 복구 로직 기동
    console.log(`[DailyPicks Fallback] 오늘(${pickDateStr}) 추천이 비어있어 즉시 자동 생성을 트리거합니다.`);

    // A. restaurants 후보군 전체 조회
    const { data: dbRestaurants, error: fetchRestError } = await supabase
      .from('restaurants')
      .select('*');

    if (fetchRestError) {
      throw new Error(`폴백 후보식당 로드 실패: ${fetchRestError.message}`);
    }

    let candidates = dbRestaurants || [];

    // 만약 후보 식당 DB가 전무한 비상 상태(콜드 스타트)인 경우 카카오 API 맛집을 우선 연동 동기화
    if (candidates.length < 5) {
      console.log('[DailyPicks Sync] 폴백용 후보가 부족하여 카카오 로컬 맛집 정보 동기화를 수행합니다.');
      
      const defaultX = '129.0596'; // 서면 경도
      const defaultY = '35.1585';  // 서면 위도
      const kakaoApiKey = process.env.KAKAO_REST_API_KEY;

      if (!kakaoApiKey) {
        throw new Error('카카오 로컬 조회를 위한 KAKAO_REST_API_KEY 환경변수가 설정되지 않았습니다.');
      }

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

        const upsertRows = mergedDocs.map((doc: KakaoDoc) => ({
          id: doc.id,
          name: doc.place_name,
          category: doc.category_name.includes('카페') ? '카페' : '음식점',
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

          if (!upsertError) {
            candidates = upsertRows as unknown as typeof candidates;
          }
        }
      }
    }

    if (candidates.length === 0) {
      return NextResponse.json(
        { error: '폴백 추천 알고리즘을 가동할 수 있는 후보 맛집 정보가 존재하지 않습니다.' },
        { status: 400 }
      );
    }

    // B. 최근 7일 내 추천 이력 식당 ID 목록 획득
    const sevenDaysAgo = new Date(kstDate.getTime() - 7 * 24 * 60 * 60 * 1000);
    const prevY = sevenDaysAgo.getUTCFullYear();
    const prevM = String(sevenDaysAgo.getUTCMonth() + 1).padStart(2, '0');
    const prevD = String(sevenDaysAgo.getUTCDate()).padStart(2, '0');
    const sevenDaysAgoStr = `${prevY}-${prevM}-${prevD}`;

    const { data: recentPicks } = await supabase
      .from('daily_picks')
      .select('restaurant_id')
      .gte('pick_date', sevenDaysAgoStr);

    const excludeIds = recentPicks ? recentPicks.map(p => p.restaurant_id) : [];

    // C. 순수 추천 함수 구동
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
      throw new Error('추천 알고리즘 기동 실패: 3개 추천 맛집을 확보하지 못했습니다.');
    }

    // D. 선정된 3곳 DB 적재 수행 (Upsert 및 무시)
    const insertRows = picks.map(p => ({
      pick_date: pickDateStr,
      restaurant_id: p.restaurant.id,
      reason: p.reason,
    }));

    const { error: insertError } = await supabase
      .from('daily_picks')
      .insert(insertRows);

    if (insertError) {
      console.warn('[DailyPicks Fallback Warning] 동시성 생성 충돌 가능성 발생:', insertError.message);
      // 만약 동시 접속자가 많아 타 프로세스에서 먼저 DB 인서트를 마친 경우,
      // 새로 삽입하지 않고 다시 DB를 실시간 쿼리하여 그 결과를 사용합니다.
      const { data: reQueryData } = await supabase
        .from('daily_picks')
        .select(`
          id,
          pick_date,
          reason,
          restaurants (*)
        `)
        .eq('pick_date', pickDateStr);

      if (reQueryData && reQueryData.length > 0) {
        const formattedRePicks = reQueryData.map((pick: DbPickJoinRow) => {
          const rest = Array.isArray(pick.restaurants) ? pick.restaurants[0] : pick.restaurants;
          return {
            id: pick.id,
            pickDate: pick.pick_date,
            reason: pick.reason,
            restaurant: {
              id: rest?.id || '',
              name: rest?.name || '',
              category: rest?.category || '',
              rating: Number(rest?.rating || 0),
              reviewCount: Number(rest?.review_count || 0),
              hasBusinessInfo: Boolean(rest?.has_business_info),
              latitude: Number(rest?.latitude || 0),
              longitude: Number(rest?.longitude || 0),
              address: rest?.address || '',
              placeUrl: rest?.place_url || '',
            },
          };
        });

        return NextResponse.json({
          success: true,
          source: 'fallback_concurrency_load',
          date: pickDateStr,
          picks: formattedRePicks,
        });
      }
    }

    // E. 맵핑 후 최종 반환
    const formattedFallbackPicks = picks.map(p => {
      // candidate 데이터 풀에서 상세 필드를 매칭해서 가져옵니다.
      const fullDetail = candidates.find(c => c.id === p.restaurant.id);
      
      return {
        id: `fallback-${p.restaurant.id}`,
        pickDate: pickDateStr,
        reason: p.reason,
        restaurant: {
          id: p.restaurant.id,
          name: p.restaurant.name,
          category: p.category,
          rating: Number(fullDetail?.rating || 0),
          reviewCount: Number(fullDetail?.review_count || 0),
          hasBusinessInfo: Boolean(fullDetail?.has_business_info),
          latitude: Number(fullDetail?.latitude || 0),
          longitude: Number(fullDetail?.longitude || 0),
          address: fullDetail?.address || '',
          placeUrl: fullDetail?.place_url || '',
        },
      };
    });

    return NextResponse.json({
      success: true,
      source: 'fallback_generated',
      date: pickDateStr,
      picks: formattedFallbackPicks,
    });

  } catch (error: unknown) {
    console.error('[DailyPicks Public API Error]:', error);
    const errorMessage = error instanceof Error ? error.message : '알 수 없는 에러';
    return NextResponse.json(
      { error: '추천 맛집 조회 중 서버 에러가 발생했습니다.', message: errorMessage },
      { status: 500 }
    );
  }
}
