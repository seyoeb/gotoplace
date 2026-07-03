import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// RLS를 무시할 수 있는 Server-side 전용 Admin 클라이언트 객체 생성 (service_role 사용)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(request: Request) {
  try {
    const { place, userId } = await request.json();
    if (!place || !userId) {
      return NextResponse.json({ error: '필수 파라미터가 누락되었습니다.' }, { status: 400 });
    }

    const detailCategory = place.category_name.split(' > ').pop() || '음식점';

    // 1. restaurants 테이블에 식당 데이터 upsert (RLS 무시 통과)
    const { error: upsertError } = await supabaseAdmin
      .from('restaurants')
      .upsert({
        id: place.id,
        name: place.place_name,
        category: detailCategory,
        latitude: parseFloat(place.y),
        longitude: parseFloat(place.x),
        address: place.road_address_name || place.address_name,
        place_url: place.place_url,
      });

    if (upsertError) {
      console.error('[API Server] 맛집 정보 upsert 실패:', upsertError);
      return NextResponse.json({ error: upsertError.message }, { status: 500 });
    }

    // 2. favorites 테이블에 찜 정보 추가 (중복 시 무시하도록 upsert 처리)
    const { error: insertError } = await supabaseAdmin
      .from('favorites')
      .upsert(
        {
          user_id: userId,
          restaurant_id: place.id,
        },
        { onConflict: 'user_id,restaurant_id', ignoreDuplicates: true }
      );

    if (insertError) {
      console.error('[API Server] 찜 추가 실패:', insertError);
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error('[API Server] POST 찜 등록 예외 발생:', err);
    const msg = err instanceof Error ? err.message : '알 수 없는 서버 에러';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');
    const restaurantId = searchParams.get('restaurantId');

    if (!userId || !restaurantId) {
      return NextResponse.json({ error: '필수 파라미터가 누락되었습니다.' }, { status: 400 });
    }

    // 3. favorites 테이블에서 찜 정보 삭제 (RLS 무시 통과)
    const { error } = await supabaseAdmin
      .from('favorites')
      .delete()
      .eq('user_id', userId)
      .eq('restaurant_id', restaurantId);

    if (error) {
      console.error('[API Server] 찜 삭제 실패:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    console.error('[API Server] DELETE 찜 삭제 예외 발생:', err);
    const msg = err instanceof Error ? err.message : '알 수 없는 서버 에러';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json({ error: 'userId가 누락되었습니다.' }, { status: 400 });
    }

    // RLS 정책을 우회하여 조인 쿼리 실행
    const { data, error } = await supabaseAdmin
      .from('favorites')
      .select('restaurant_id, restaurants(*)')
      .eq('user_id', userId);

    if (error) {
      console.error('[API Server] 찜 조회 실패:', error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    console.error('[API Server] GET 찜 조회 예외 발생:', err);
    const msg = err instanceof Error ? err.message : '알 수 없는 서버 에러';
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

