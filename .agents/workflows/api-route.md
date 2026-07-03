# API 라우트 작성 규칙 (api-route.md)

이 문서는 프로젝트 내에서 API 라우트(특히 Kakao Local API 프록시 라우트)를 구현할 때 지켜야 할 보안 및 통신 규칙을 정의합니다.

---

## 🔒 보안 규칙: 외부 API 키 노출 방지

### 1. 절대 클라이언트 코드에 하드코딩 금지
- 카카오맵 API 키, Kakao REST API 키, Supabase API 키 등 모든 비밀 정보는 클라이언트 컴포넌트나 static 파일에 노출하지 않습니다.
- 민감한 키 정보는 반드시 `.env.local` 파일에서 서버 측 환경변수로만 로드합니다.

### 2. 모든 외부 API 호출은 프록시 라우트 핸들러를 경유
- 클라이언트 컴포넌트(`'use client'`)에서 카카오 로컬 검색 등 외부 API로 직접 HTTP 요청을 보내지 않습니다.
- 반드시 `/src/app/api/*` 아래에 라우트 핸들러(Route Handler)를 작성하고, 클라이언트에서는 해당 라우트 핸들러를 호출하도록 구현합니다.

---

## 🛠️ API 라우트 핸들러 구현 표준 (`src/app/api/` 하위)

### 1. Kakao Local API 프록시 예시 (`src/app/api/places/route.ts`)
- Kakao Local API와 통신하는 라우트 핸들러는 서버 전용 환경변수 `KAKAO_REST_API_KEY`를 사용합니다.
- 다음 패턴으로 구현합니다:
```typescript
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('query');
  const x = searchParams.get('x'); // 경도
  const y = searchParams.get('y'); // 위도
  
  if (!query) {
    return NextResponse.json({ error: '검색어가 필요합니다.' }, { status: 400 });
  }

  const apiKey = process.env.KAKAO_REST_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: '서버 설정 오류: API 키가 없습니다.' }, { status: 500 });
  }

  try {
    const kakaoUrl = `https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(query)}&x=${x}&y=${y}`;
    const response = await fetch(kakaoUrl, {
      headers: {
        Authorization: `KakaoAK ${apiKey}`,
      },
    });

    if (!response.ok) {
      throw new Error(`카카오 API 에러: ${response.status}`);
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: '외부 API 호출 중 서버 오류가 발생했습니다.' }, { status: 500 });
  }
}
```

### 2. 표준 응답 및 에러 핸들링
- 클라이언트가 이해하기 쉬운 한국어 에러 메시지를 응답 객체에 포함합니다.
- 성공적인 응답은 `NextResponse.json(data)` 형식으로 반환합니다.
- 예외 상황 발생 시 적절한 HTTP 상태 코드(400, 401, 403, 404, 500)를 명확히 지정합니다.
