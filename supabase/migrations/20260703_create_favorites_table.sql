-- 1. favorites 테이블 생성
-- 사용자가 찜한 맛집 목록을 저장하는 영속화 테이블입니다.
CREATE TABLE IF NOT EXISTS favorites (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    restaurant_id text REFERENCES restaurants(id) ON DELETE CASCADE NOT NULL,
    created_at timestamptz DEFAULT now(),
    UNIQUE(user_id, restaurant_id)
);

-- 2. RLS(Row Level Security) 활성화
ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;

-- 3. RLS 정책 정의
DROP POLICY IF EXISTS "사용자는 본인의 찜 목록만 조회할 수 있다." ON favorites;
CREATE POLICY "사용자는 본인의 찜 목록만 조회할 수 있다." 
ON favorites FOR SELECT 
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "사용자는 본인의 찜 정보만 추가할 수 있다." ON favorites;
CREATE POLICY "사용자는 본인의 찜 정보만 추가할 수 있다." 
ON favorites FOR INSERT 
TO authenticated
WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "사용자는 본인의 찜 정보만 삭제할 수 있다." ON favorites;
CREATE POLICY "사용자는 본인의 찜 정보만 삭제할 수 있다." 
ON favorites FOR DELETE 
TO authenticated
USING (auth.uid() = user_id);

-- 4. 빠른 조회를 위한 인덱스 생성
CREATE INDEX IF NOT EXISTS idx_favorites_user_id ON favorites(user_id);

-- 5. restaurants 캐시 테이블 RLS 정책 정의 (일반 로그인 사용자의 upsert 권한 보장)
ALTER TABLE restaurants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "누구나 맛집 정보를 조회할 수 있다." ON restaurants;
CREATE POLICY "누구나 맛집 정보를 조회할 수 있다." 
ON restaurants FOR SELECT 
TO authenticated, anon
USING (true);

DROP POLICY IF EXISTS "인증된 사용자는 맛집 정보를 등록할 수 있다." ON restaurants;
CREATE POLICY "인증된 사용자는 맛집 정보를 등록할 수 있다." 
ON restaurants FOR INSERT 
TO authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "인증된 사용자는 맛집 정보를 수정할 수 있다." ON restaurants;
CREATE POLICY "인증된 사용자는 맛집 정보를 수정할 수 있다." 
ON restaurants FOR UPDATE 
TO authenticated
USING (true)
WITH CHECK (true);

