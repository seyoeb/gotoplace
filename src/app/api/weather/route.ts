import { NextResponse } from 'next/server';

interface WeatherCacheEntry {
  data: {
    temp: number;
    status: 'rain' | 'hot' | 'cold' | 'normal';
    description: string;
    categories: string[];
    message: string;
  };
  expiry: number;
}

const cache = new Map<string, WeatherCacheEntry>();
const CACHE_TTL_MS = 30 * 60 * 1000; // 30분 캐싱

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = searchParams.get('lat');
  const lon = searchParams.get('lon');

  if (!lat || !lon) {
    return NextResponse.json(
      { error: '위치 정보(lat, lon)가 누락되었습니다.' },
      { status: 400 }
    );
  }

  // 캐시 키 생성 (소수점 3자리 정도로 반올림하여 근처 위치일 경우 캐시를 공유하도록 함)
  const roundLat = parseFloat(lat).toFixed(3);
  const roundLon = parseFloat(lon).toFixed(3);
  const cacheKey = `${roundLat}_${roundLon}`;

  const cached = cache.get(cacheKey);
  const now = Date.now();

  if (cached && now < cached.expiry) {
    console.log(`[Weather Cache Hit] 날씨 데이터를 캐시에서 로드합니다. (키: ${cacheKey})`);
    return NextResponse.json(cached.data);
  }

  const apiKey = process.env.OPENWEATHER_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: '서버 환경 변수에 OPENWEATHER_API_KEY가 설정되어 있지 않습니다.' },
      { status: 500 }
    );
  }

  try {
    const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${apiKey}&units=metric&lang=kr`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`OpenWeather API 호출 실패 (상태코드: ${response.status})`);
    }

    const weatherData = await response.json();

    const temp = weatherData.main.temp;
    const weatherId = weatherData.weather?.[0]?.id;
    const weatherMain = weatherData.weather?.[0]?.main;
    const description = weatherData.weather?.[0]?.description || '맑음';

    let status: 'rain' | 'hot' | 'cold' | 'normal' = 'normal';
    let categories: string[] = [];
    let message = '';

    // 비/눈 판단 (날씨 ID: 2xx~6xx)
    const isRainOrSnow = (weatherId >= 200 && weatherId < 700) || weatherMain === 'Rain' || weatherMain === 'Snow';

    if (isRainOrSnow) {
      status = 'rain';
      categories = ['한식', '술집'];
      message = '비 오는 날엔 뜨끈한 국물 요리나 감자전에 막걸리 어때요?';
    } else if (temp >= 28) {
      status = 'hot';
      categories = ['일식', '카페'];
      message = '오늘 같이 더운 날엔 시원한 소바나 카페에서 아메리카노 한 잔 어떠세요?';
    } else if (temp <= 5) {
      status = 'cold';
      categories = ['한식', '중식'];
      message = '매서운 추위에는 몸을 녹여줄 따뜻한 국물 요리나 칼칼한 짬뽕을 추천해요.';
    } else {
      status = 'normal';
      categories = ['양식', '디저트'];
      message = '활동하기 딱 좋은 날씨네요! 오늘 메뉴로 맛있는 파스타나 달콤한 디저트는 어떠세요?';
    }

    const responseData = {
      temp,
      status,
      description,
      categories,
      message,
    };

    cache.set(cacheKey, {
      data: responseData,
      expiry: now + CACHE_TTL_MS,
    });

    console.log(`[Weather Cache Write] 날씨 데이터를 캐시에 새로 기록했습니다. (키: ${cacheKey})`);
    return NextResponse.json(responseData);
  } catch (error: unknown) {
    console.error('날씨 API 프록시 에러:', error);
    const errorMessage = error instanceof Error ? error.message : '알 수 없는 에러';
    return NextResponse.json(
      { error: '날씨 정보를 조회하는 중 문제가 발생했습니다.', message: errorMessage },
      { status: 500 }
    );
  }
}
