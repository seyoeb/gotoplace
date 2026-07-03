import { NextResponse } from 'next/server';

/**
 * 카카오 로컬 API 요청 응답 인메모리 캐시 저장소
 * 동일한 위치, 카테고리 요청에 대해 중복 호출을 방지하여 API 호출 사용량을 최적화합니다.
 */
interface KakaoRawDocument {
  id: string;
  place_name: string;
  category_name: string;
  phone: string;
  address_name: string;
  road_address_name: string;
  x: string;
  y: string;
  place_url: string;
  distance: string;
}

interface CacheEntry {
  data: {
    documents: KakaoRawDocument[];
    meta: {
      total_count: number;
    };
  };
  expiry: number;  // 캐시 만료 시각 (밀리초 타임스탬프)
}

// 파일 스코프 전역 캐시 맵 정의
const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 5 * 60 * 1000; // 캐시 유효 시간: 5분

/**
 * 카카오 Local API 호출 프록시 핸들러
 * 
 * 보안 규칙에 따라 클라이언트 브라우저 노출 없이 서버 측에서 Kakao REST API 키를 사용해 호출을 대행합니다.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const x = searchParams.get('x');               // 경도 (Longitude)
  const y = searchParams.get('y');               // 위도 (Latitude)
  const radius = searchParams.get('radius') || '1000'; // 검색 반경 (기본 1000m)
  const category = searchParams.get('category') || '전체'; // 클라이언트가 누른 카테고리 탭 값
  const query = searchParams.get('query');        // 추가할 키워드 검색어
  const isLocationSearch = searchParams.get('isLocationSearch') === 'true';

  // 1단계: 필수 입력 검증 (위도와 경도가 누락되었을 시 400 에러 처리)
  if (!x || !y) {
    return NextResponse.json(
      { error: '위치 정보(x, y)가 누락되었습니다.' },
      { status: 400 }
    );
  }

  // 2단계: 서버 인메모리 캐시 확인 (Cache Hit 판정)
  const cacheKey = isLocationSearch
    ? `${x}_${y}_${radius}_loc_${query}`
    : query 
      ? `${x}_${y}_${radius}_q_${query}`
      : `${x}_${y}_${radius}_${category}`;
  const cached = cache.get(cacheKey);
  const now = Date.now();

  if (cached && now < cached.expiry) {
    console.log(`[Cache Hit] 카카오 로컬 API 응답을 캐시에서 로드합니다. (키: ${cacheKey})`);
    return NextResponse.json(cached.data);
  }

  // 3단계: 카카오 REST API 키 검증
  const kakaoApiKey = process.env.KAKAO_REST_API_KEY;
  if (!kakaoApiKey) {
    return NextResponse.json(
      { error: '서버 환경 변수에 KAKAO_REST_API_KEY가 존재하지 않습니다.' },
      { status: 500 }
    );
  }

  // 카카오 호출 헤더 정의
  const headers = {
    Authorization: `KakaoAK ${kakaoApiKey}`,
  };

  try {
    let resultDocuments: KakaoRawDocument[] = [];

    // 4단계: 키워드 검색 또는 카테고리 종류에 따른 카카오 API 분기 처리
    if (isLocationSearch && query) {
      // 장소 검색 모드: 전국 범위 검색 (radius 제거 → 거리 제한 없음), 최대 5개 후보
      const url = `https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(query)}&x=${x}&y=${y}&size=5`;
      const res = await fetch(url, { headers });

      if (!res.ok) {
        throw new Error(`카카오 장소 검색 API 호출 실패: ${query} (상태코드: ${res.status})`);
      }

      const data = await res.json();
      resultDocuments = data.documents || [];
    } else if (query) {
      // 키워드 검색 API 호출 (x, y 좌표를 제공하여 좌표 기준 거리순 정렬 데이터 수신)
      const url = `https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(query)}&x=${x}&y=${y}&radius=${radius}`;
      const res = await fetch(url, { headers });

      if (!res.ok) {
        throw new Error(`카카오 키워드 검색 API 호출 실패: ${query} (상태코드: ${res.status})`);
      }

      const data = await res.json();
      resultDocuments = data.documents || [];
    } else if (category === '전체') {
      // '전체'의 경우, 음식점(FD6)과 카페(CE7) 데이터를 각각 호출한 뒤 병합합니다.
      const fd6Url = `https://dapi.kakao.com/v2/local/search/category.json?category_group_code=FD6&x=${x}&y=${y}&radius=${radius}`;
      const ce7Url = `https://dapi.kakao.com/v2/local/search/category.json?category_group_code=CE7&x=${x}&y=${y}&radius=${radius}`;

      // 병렬 요청 처리로 대기 성능 단축
      const [fd6Res, ce7Res] = await Promise.all([
        fetch(fd6Url, { headers }),
        fetch(ce7Url, { headers }),
      ]);

      if (!fd6Res.ok || !ce7Res.ok) {
        throw new Error(`카카오 API 호출 실패: FD6(${fd6Res.status}), CE7(${ce7Res.status})`);
      }

      const [fd6Data, ce7Data] = await Promise.all([fd6Res.json(), ce7Res.json()]);

      const fd6Docs = fd6Data.documents || [];
      const ce7Docs = ce7Data.documents || [];

      // 두 카테고리 배열을 합치고 거리(distance) 순으로 오름차순 정렬합니다.
      resultDocuments = [...fd6Docs, ...ce7Docs].sort(
        (a, b) => parseInt(a.distance, 10) - parseInt(b.distance, 10)
      );
    } else if (category === '카페') {
      // '카페'는 카카오가 제공하는 기본 카테고리 그룹 코드 CE7를 바로 씁니다.
      const url = `https://dapi.kakao.com/v2/local/search/category.json?category_group_code=CE7&x=${x}&y=${y}&radius=${radius}`;
      const res = await fetch(url, { headers });

      if (!res.ok) {
        throw new Error(`카카오 카페 API 호출 실패 (상태코드: ${res.status})`);
      }

      const data = await res.json();
      resultDocuments = data.documents || [];
    } else if (category === '디저트') {
      // '디저트'는 카페(CE7) 그룹 내에서 '디저트' 또는 '베이커리' 키워드로 검색합니다.
      const url = `https://dapi.kakao.com/v2/local/search/keyword.json?category_group_code=CE7&query=${encodeURIComponent(
        '디저트'
      )}&x=${x}&y=${y}&radius=${radius}`;
      const res = await fetch(url, { headers });

      if (!res.ok) {
        throw new Error(`카카오 디저트 API 호출 실패 (상태코드: ${res.status})`);
      }

      const data = await res.json();
      resultDocuments = data.documents || [];
    } else {
      // '한식', '중식', '일식', '양식', '술집' 등은 음식점(FD6) 카테고리 그룹 안에서 해당 키워드로 검색합니다.
      const url = `https://dapi.kakao.com/v2/local/search/keyword.json?category_group_code=FD6&query=${encodeURIComponent(
        category
      )}&x=${x}&y=${y}&radius=${radius}`;
      const res = await fetch(url, { headers });

      if (!res.ok) {
        throw new Error(`카카오 키워드 API 호출 실패: ${category} (상태코드: ${res.status})`);
      }

      const data = await res.json();
      resultDocuments = data.documents || [];
    }

    // 5단계: 응답 데이터를 규격화하여 반환 데이터 가공
    const responseData = {
      documents: resultDocuments,
      meta: {
        total_count: resultDocuments.length,
      },
    };

    // 6단계: 인메모리 캐시 갱신 (유효기간 5분 지정)
    cache.set(cacheKey, {
      data: responseData,
      expiry: Date.now() + CACHE_TTL_MS,
    });

    console.log(`[Cache Write] 카카오 API 응답을 캐시에 새로 기록했습니다. (키: ${cacheKey})`);
    return NextResponse.json(responseData);
  } catch (error: unknown) {
    console.error('프록시 라우트 에러:', error);
    const errorMessage = error instanceof Error ? error.message : '알 수 없는 에러';
    return NextResponse.json(
      { error: '서버가 카카오 API로부터 데이터를 가져오는 중 예외가 발생했습니다.', message: errorMessage },
      { status: 500 }
    );
  }
}
