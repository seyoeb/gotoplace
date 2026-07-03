-- 1. restaurants 캐시 테이블 생성
-- 카카오 로컬 API로부터 조회한 주변 맛집 정보를 일시 보존하고 추천 알고리즘의 후보군으로 활용합니다.
CREATE TABLE IF NOT EXISTS restaurants (
    id text PRIMARY KEY,                                      -- 카카오맵 장소 ID (place_id)
    name text NOT NULL,                                       -- 식당 이름
    category text NOT NULL,                                   -- 카테고리 (한식, 중식, 일식, 양식, 카페, 술집 등)
    rating numeric DEFAULT 0,                                 -- 평점 (v1 시점엔 0 기본, 차후 활용)
    review_count integer DEFAULT 0,                           -- 리뷰 수 (v1 시점엔 0 기본, 차후 활용)
    has_business_info boolean DEFAULT true,                   -- 영업 정보 존재 여부
    latitude numeric NOT NULL,                                -- 위도
    longitude numeric NOT NULL,                               -- 경도
    address text,                                             -- 지번 주소 또는 도로명 주소
    place_url text,                                           -- 카카오맵 연결 링크 URL
    created_at timestamptz DEFAULT now()                      -- 데이터 수집 시각
);

-- 2. daily_picks 테이블 생성
-- 매일 선정된 오늘의 추천 맛집 3곳을 저장하는 영속화 테이블입니다.
CREATE TABLE IF NOT EXISTS daily_picks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),            -- UUID 식별자
    pick_date date NOT NULL,                                  -- 추천 기준일 (KST 기준 YYYY-MM-DD)
    restaurant_id text REFERENCES restaurants(id) ON DELETE CASCADE NOT NULL, -- 대상 식당 외래키
    reason text NOT NULL,                                     -- 추천 사유 (템플릿 기반 텍스트)
    created_at timestamptz DEFAULT now(),                      -- 데이터 생성 시각
    UNIQUE (pick_date, restaurant_id)                         -- 동일 날짜에 같은 식당 중복 추천 방지 복합 유니크 제약
);

-- 3. 빠른 쿼리 조회를 위한 인덱스 정의
CREATE INDEX IF NOT EXISTS idx_restaurants_category ON restaurants(category);
CREATE INDEX IF NOT EXISTS idx_daily_picks_date ON daily_picks(pick_date);
