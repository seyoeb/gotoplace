'use client';

import { useEffect, useState } from 'react';
import { useGeolocation } from '@/hooks/useGeolocation';
import KakaoMap, { KakaoPlace } from '@/components/KakaoMap';
import CategoryTabs from '@/components/CategoryTabs';
import PlaceCard from '@/components/PlaceCard';
import { createClient } from '@/utils/supabase/client';
import { useDebounce } from '@/hooks/useDebounce';
import dynamic from 'next/dynamic';

const DailyPickSection = dynamic(() => import('@/components/DailyPickSection'), { ssr: false });
const MenuRoulette = dynamic(() => import('@/components/MenuRoulette'), { ssr: false });

/**
 * Go To Place 메인 대시보드 페이지 컴포넌트
 * 
 * useGeolocation 훅을 통해 위치를 확인하고, Next.js API 프록시 라우트로부터
 * 1km 반경 내 맛집 정보를 로드하여 카테고리 필터링 기능을 제공합니다.
 * 
 * 개인화 및 검색 개선 사항:
 * 1. 실시간 날씨 기반 맛집 카테고리 및 문구 추천 (WeatherSection)
 * 2. 찜하기 기능 (Supabase Auth/Favorites 연동 & RLS 검증)
 * 3. 최근 본 맛집 가로 스크롤 섹션 (LocalStorage 기반, 최대 20개 저장)
 * 4. 400ms 디바운스 적용 식당 키워드 검색바 (useDebounce)
 */
export default function Home() {
  // 1. 상태값 관리 선언 (TypeScript strict 타이핑 준수)
  const { coords, error: geoError, loading: geoLoading } = useGeolocation();
  const [selectedCategory, setSelectedCategory] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      return params.get('category') || '전체';
    }
    return '전체';
  });
  const [places, setPlaces] = useState<KakaoPlace[]>([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  
  // 리스트 더보기 상태값 (기본 10개 노출)
  const [visibleCount, setVisibleCount] = useState<number>(10);
  
  const [isFetching, setIsFetching] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Supabase 클라이언트 및 개인화용 상태값
  const supabase = createClient();
  const [userId, setUserId] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set());

  // 1. anchor 좌표 및 검색 모드 토글 상태
  // override가 null이면 coords 파생값 사용 → effect 내 setState 없애 + Hook 배열 크기 고정
  const [anchorLatOverride, setAnchorLatOverride] = useState<number | null>(null);
  const [anchorLngOverride, setAnchorLngOverride] = useState<number | null>(null);
  const anchorLat = anchorLatOverride ?? coords.latitude;
  const anchorLng = anchorLngOverride ?? coords.longitude;
  const [anchorName, setAnchorName] = useState<string>('내 위치');
  const [searchMode, setSearchMode] = useState<'places' | 'locations'>('places');
  const [locationSuggestions, setLocationSuggestions] = useState<KakaoPlace[]>([]);
  const [showDropdown, setShowDropdown] = useState<boolean>(false);
  const [isSearchingLocation, setIsSearchingLocation] = useState<boolean>(false);

  // 식당 키워드 검색 상태 관리
  const [searchQuery, setSearchQuery] = useState<string>('');
  const debouncedSearchQuery = useDebounce(searchQuery, 400);
  const [searchRadius, setSearchRadius] = useState<number>(3000); // 기본 검색 반경: 3km (3000m)



  // 2. 장소 검색 모드 실시간 제안 리스트 가져오기 (디바운스 400ms 적용)
  // effect 내에서 즉시 상태를 비우는 set-state-in-effect 경고를 피하기 위해, 제안 데이터 조회 성공 시에만 상태를 설정합니다.
  useEffect(() => {
    if (searchMode !== 'locations' || !debouncedSearchQuery) {
      return;
    }

    const fetchLocations = async () => {
      setIsSearchingLocation(true);
      try {
        const res = await fetch(
          `/api/places?x=${coords.longitude}&y=${coords.latitude}&query=${encodeURIComponent(
            debouncedSearchQuery
          )}&isLocationSearch=true`
        );
        if (res.ok) {
          const data = await res.json();
          setLocationSuggestions(data.documents || []);
          setShowDropdown(true);
        }
      } catch (err) {
        console.error('장소 검색 API 오류:', err);
      } finally {
        setIsSearchingLocation(false);
      }
    };

    fetchLocations();
  }, [searchMode, debouncedSearchQuery, coords]);

  // 4. 내 물리 위치 복귀 핸들러
  const handleResetToMyLocation = () => {
    if (coords.latitude && coords.longitude) {
      setAnchorLatOverride(null);
      setAnchorLngOverride(null);
      setAnchorName('내 위치');
      setSearchQuery('');
      setLocationSuggestions([]);
      setShowDropdown(false);
      setSearchRadius(3000);
      setSelectedCategory('전체');
      setSearchMode('places');
    }
  };

  // 5. 장소 드롭다운 선택 핸들러
  const handleSelectLocation = (loc: KakaoPlace) => {
    setAnchorLatOverride(parseFloat(loc.y));
    setAnchorLngOverride(parseFloat(loc.x));
    setAnchorName(loc.place_name);
    setSearchQuery('');
    setLocationSuggestions([]);
    setShowDropdown(false);
    setSearchMode('places'); // 앵커 설정이 끝났으므로 검색 모드를 다시 맛집 검색으로 전환
    setSelectedCategory('전체');
    setVisibleCount(10);
  };

  // 6. 드롭다운 바깥 영역 클릭 시 닫기
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.relative')) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, []);

  // 2. Supabase Auth 세션 및 찜 정보 동기화
  useEffect(() => {
    const checkUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setUserId(user.id);
        
        // 찜 목록 가져오기 (서버 API 호출 - RLS 우회 - 캐시 방지)
        try {
          const res = await fetch(`/api/favorites?userId=${encodeURIComponent(user.id)}&t=${Date.now()}`);
          if (res.ok) {
            const resData = await res.json();
            if (resData.success && resData.data) {
              setFavoriteIds(new Set(resData.data.map((item: { restaurant_id: string }) => item.restaurant_id)));
            }
          }
        } catch (err) {
          console.error('초기 찜 로드 실패:', err);
        }
      }
    };
    
    checkUser();
    
    // 인증 상태 변화 리스너
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setUserId(session.user.id);
        // 사용자 찜 정보 동적 로드 (서버 API 호출 - RLS 우회 - 캐시 방지)
        fetch(`/api/favorites?userId=${encodeURIComponent(session.user.id)}&t=${Date.now()}`)
          .then(res => {
            if (!res.ok) throw new Error();
            return res.json();
          })
          .then(resData => {
            if (resData.success && resData.data) {
              setFavoriteIds(new Set(resData.data.map((item: { restaurant_id: string }) => item.restaurant_id)));
            }
          })
          .catch(err => console.error('세션 변경 찜 로드 실패:', err));
      } else {
        setUserId(null);
        setFavoriteIds(new Set());
      }
    });
    
    return () => {
      subscription.unsubscribe();
    };
  }, [supabase]);

  // 찜하기 버튼 토글 핸들러 (로그인 유도 & restaurants 선 upsert & favorites insert/delete)
  const handleToggleFavorite = async (place: KakaoPlace) => {
    const isFav = favoriteIds.has(place.id);
    console.log('[handleToggleFavorite] 시작 - userId:', userId, 'placeId:', place.id, 'isFav:', isFav);
    
    if (!userId) {
      console.warn('[handleToggleFavorite] userId가 비어있어 찜 추가가 불가능합니다.');
      alert('찜하기 기능을 사용하시려면 로그인이 필요합니다.');
      if (confirm('카카오 로그인을 진행하시겠습니까?')) {
        await supabase.auth.signInWithOAuth({
          provider: 'kakao',
          options: {
            redirectTo: `${window.location.origin}/auth/callback`,
          },
        });
      }
      return;
    }
    
    if (isFav) {
      // 찜 해제 (서버 API 호출 - RLS 정책 우회)
      try {
        console.log('[handleToggleFavorite] 찜 해제 API 호출 시작');
        const res = await fetch(`/api/favorites?userId=${encodeURIComponent(userId)}&restaurantId=${encodeURIComponent(place.id)}`, {
          method: 'DELETE',
        });
        
        if (res.ok) {
          console.log('[handleToggleFavorite] 찜 해제 API 호출 성공');
          setFavoriteIds(prev => {
            const next = new Set(prev);
            next.delete(place.id);
            return next;
          });
        } else {
          const errData = await res.json();
          console.error('[handleToggleFavorite] 찜 해제 실패:', errData.error);
          alert(`찜 해제 실패: ${errData.error}`);
        }
      } catch (err) {
        console.error('[handleToggleFavorite] 찜 해제 네트워크 오류:', err);
        alert('찜 해제 중 네트워크 오류가 발생했습니다.');
      }
    } else {
      // 찜 추가 (서버 API 호출 - RLS 정책 우회)
      try {
        console.log('[handleToggleFavorite] 찜 추가 API 호출 시작');
        const res = await fetch('/api/favorites', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ place, userId }),
        });
        
        if (res.ok) {
          console.log('[handleToggleFavorite] 찜 추가 API 호출 성공');
          setFavoriteIds(prev => {
            const next = new Set(prev);
            next.add(place.id);
            return next;
          });
        } else {
          const errData = await res.json();
          console.error('[handleToggleFavorite] 찜 등록 실패:', errData.error);
          alert(`찜 등록 실패: ${errData.error}`);
        }
      } catch (err) {
        console.error('[handleToggleFavorite] 찜 등록 네트워크 오류:', err);
        alert('찜 등록 중 네트워크 오류가 발생했습니다.');
      }
    }
  };

  // 7. 위치 좌표(anchorLat/anchorLng), 카테고리 또는 검색 조건 변경 시 실시간 맛집 데이터 갱신
  useEffect(() => {
    // 위치 탐색 로딩 중이거나 장소 검색 모드(드롭다운 선택 중)이면 패칭을 대기합니다.
    if (geoLoading || searchMode === 'locations') return;

    const fetchPlaces = async () => {
      setIsFetching(true);
      setFetchError(null);
      
      try {
        let queryUrl = '';
        if (debouncedSearchQuery) {
          // 키워드 검색 모드: anchorLat/anchorLng 기준 검색어 및 동적 검색 반경(searchRadius) 파라미터 적용
          queryUrl = `/api/places?x=${anchorLng}&y=${anchorLat}&query=${encodeURIComponent(
            debouncedSearchQuery
          )}&radius=${searchRadius}`;
        } else {
          // 기본 카테고리 필터 모드: anchorLat/anchorLng 기준 반경 1km (1000m)
          queryUrl = `/api/places?x=${anchorLng}&y=${anchorLat}&category=${encodeURIComponent(
            selectedCategory
          )}&radius=1000`;
        }
        
        const response = await fetch(queryUrl);
        if (!response.ok) {
          throw new Error('맛집 데이터를 가져오는데 실패했습니다.');
        }

        const data = await response.json();
        setPlaces(data.documents || []);
        setSelectedPlaceId(null); // 카테고리/검색어 갱신 시 선택 식당 초기화
      } catch (err: unknown) {
        console.error('맛집 조회 오류:', err);
        const errorMessage = err instanceof Error ? err.message : '데이터를 조회하는 중 문제가 발생했습니다.';
        setFetchError(errorMessage);
      } finally {
        setIsFetching(false);
      }
    };

    fetchPlaces();
  }, [geoLoading, searchMode, anchorLat, anchorLng, selectedCategory, debouncedSearchQuery, searchRadius]);

  // 현재 노출할 갯수만큼 맛집 목록 슬라이싱 추출
  const visiblePlaces = places.slice(0, visibleCount);

  // 현재 위치 권한이 거부되었을 때 표시할 알림 플래그 계산
  const isFallbackLocation = geoError !== null;

  // 앵커와 물리 현재 위치 오차 비교
  const isCurrentlyAnchored =
    coords.latitude &&
    coords.longitude &&
    (Math.abs(anchorLat - coords.latitude) > 0.0001 ||
     Math.abs(anchorLng - coords.longitude) > 0.0001);

  return (
    <main className="flex flex-col w-full min-h-screen bg-slate-50 text-slate-800 pb-12">
      {/* 3-2. 본문 컨텐츠 레이아웃 */}
      <div className="flex flex-col w-full max-w-7xl mx-auto px-4 md:px-6 py-4 gap-5">
        
        {/* 위치 권한 거부 안내 배너 */}
        {isFallbackLocation && (
          <div className="w-full bg-amber-50 border border-amber-200/60 rounded-xl p-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 text-amber-800 shadow-sm transition-all duration-300 animate-fadeIn">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-lg">⚠️</span>
              <p className="font-medium">
                위치 권한이 거부되어 기본 위치인 **부산 서면** 기준으로 맛집을 조회합니다. 
              </p>
            </div>
            <span className="text-[10px] text-amber-500 font-semibold bg-amber-100/50 px-2 py-0.5 rounded">
              서면역 중심 1km
            </span>
          </div>
        )}

        {/* 앵커 탐색 중 안내 및 복귀 배너 */}
        {isCurrentlyAnchored && (
          <div className="w-full bg-blue-50 border border-blue-200/60 rounded-xl p-4 shadow-sm animate-fadeIn">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="flex items-center gap-2 text-sm text-blue-800">
                <span className="text-base">📍</span>
                <p className="font-bold m-0 text-slate-700">
                  <strong>{anchorName}</strong> 주변 맛집을 탐색 중입니다.
                </p>
              </div>
              <button
                onClick={handleResetToMyLocation}
                className="text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-xl border-0 cursor-pointer shadow transition-all duration-200 hover:scale-105 shrink-0 flex items-center gap-1.5"
              >
                🔄 내 위치로 돌아가기
              </button>
            </div>
          </div>
        )}

        {/* Phase 4: 식당 키워드 검색바 (400ms 디바운스, X 클릭 시 리셋, 맛집명/장소 세그먼트 토글 탑재) */}
        <section className="w-full flex flex-col gap-2">
          {/* 모드 토글 세그먼트 컨트롤 */}
          <div className="flex gap-1 bg-slate-200/70 p-1 rounded-xl w-fit text-xs font-bold">
            <button
              onClick={() => {
                setSearchMode('places');
                setSearchQuery('');
                setShowDropdown(false);
              }}
              className={`px-3 py-1.5 rounded-lg border-0 cursor-pointer transition-all duration-200 ${
                searchMode === 'places' ? 'bg-white shadow-sm text-blue-600 font-extrabold' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              🍽️ 맛집명 검색
            </button>
            <button
              onClick={() => {
                setSearchMode('locations');
                setSearchQuery('');
                setShowDropdown(false);
              }}
              className={`px-3 py-1.5 rounded-lg border-0 cursor-pointer transition-all duration-200 ${
                searchMode === 'locations' ? 'bg-white shadow-sm text-blue-600 font-extrabold' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              📍 장소 주변 검색
            </button>
          </div>

          <div className="relative w-full bg-white rounded-2xl border border-slate-200/80 shadow-sm p-4 flex items-center gap-3 focus-within:ring-2 focus-within:ring-blue-100 focus-within:border-blue-400 transition-all duration-200 animate-fadeIn">
            <span className="text-lg shrink-0">{searchMode === 'places' ? '🔍' : '🗺️'}</span>
            <input
              type="text"
              placeholder={
                searchMode === 'places'
                  ? '식당 이름, 돈까스, 술집 등 원하는 키워드를 입력하세요...'
                  : '해운대, 광안리, 서면역 등 찾고 싶은 장소명을 입력하세요...'
              }
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                if (searchMode === 'places' && val) {
                  setSelectedCategory('전체');
                  setVisibleCount(10);
                }
                if (val === '') {
                  setSearchRadius(3000);
                  setShowDropdown(false);
                  setLocationSuggestions([]);
                }
              }}
              onFocus={() => {
                if (searchMode === 'locations' && locationSuggestions.length > 0) {
                  setShowDropdown(true);
                }
              }}
              className="flex-1 text-sm text-slate-800 placeholder-slate-400 bg-transparent border-0 focus:outline-none"
            />
            {searchQuery && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSearchRadius(3000);
                  setShowDropdown(false);
                  setLocationSuggestions([]);
                }}
                className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-700 px-3 py-2 rounded-lg border-0 cursor-pointer font-bold transition-all duration-200"
              >
                ✕ 지우기
              </button>
            )}

            {/* 장소 제안 목록 드롭다운 (장소 모드 전용) */}
            {searchMode === 'locations' && showDropdown && (
              <div className="absolute left-0 right-0 top-full mt-2 z-50 bg-white rounded-2xl border border-slate-200/80 shadow-lg overflow-hidden flex flex-col max-h-60 overflow-y-auto animate-fadeIn">
                {isSearchingLocation ? (
                  <div className="p-4 text-center text-xs text-slate-400 font-semibold flex items-center justify-center gap-2">
                    <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-slate-400"></div>
                    <span>장소 검색 중...</span>
                  </div>
                ) : locationSuggestions.length === 0 ? (
                  <div className="p-4 text-center text-xs text-rose-500 font-bold">
                    ⚠️ 장소를 찾을 수 없어요
                  </div>
                ) : (
                  locationSuggestions.map((loc, idx) => {
                    const detailCat = loc.category_name.split(' > ').pop() || '장소';
                    return (
                      <div
                        key={loc.id || idx}
                        onClick={() => handleSelectLocation(loc)}
                        className="px-4 py-3 hover:bg-slate-50 cursor-pointer flex flex-col gap-0.5 border-b border-slate-100 last:border-0 transition-colors duration-150"
                      >
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-slate-800 text-xs">{loc.place_name}</span>
                          <span className="text-[9px] bg-slate-100 text-slate-400 px-1.5 py-0.5 rounded font-medium">
                            {detailCat}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 line-clamp-1">
                          {loc.road_address_name || loc.address_name}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </section>

        {/* Phase 2 & 4: 오늘의 추천 맛집 (50%) & 메뉴 룰렛 (50%) 통합 그리드 */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <DailyPickSection />
          <MenuRoulette
            places={places}
            onSelectPlace={(placeId) => {
              setSelectedPlaceId(placeId);
            }}
          />
        </section>



        {/* 카테고리 선택 영역 (전체 가로폭) */}
        <section className="w-full flex flex-col gap-2">
          <span className="text-xs font-bold text-slate-400 px-1">🔍 카테고리 필터</span>
          <CategoryTabs
            selectedCategory={selectedCategory}
            onChangeCategory={(cat) => {
              setSelectedCategory(cat);
              setVisibleCount(10); // 탭 전환 시 화면 표시 개수를 10개로 즉시 리셋
            }}
          />
        </section>

        {/* 개선된 레이아웃: 지도는 화면 상단에 고정 배치 (모바일 40vh, 데스크톱 50vh) */}
        <section className="w-full">
          {geoLoading ? (
            <div className="w-full h-[40vh] md:h-[50vh] bg-slate-100/80 rounded-2xl flex flex-col justify-center items-center gap-3 border border-slate-200/50 animate-pulse">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-400"></div>
              <span className="text-xs font-semibold text-slate-400">현재 내 위치를 조회하고 있습니다...</span>
            </div>
          ) : (
            <KakaoMap
              latitude={anchorLat}
              longitude={anchorLng}
              myLatitude={coords.latitude}
              myLongitude={coords.longitude}
              // 더보기로 필터링되어 화면에 표시된 개수만큼만 마커 표시
              places={visiblePlaces}
              selectedPlaceId={selectedPlaceId}
              anchorName={anchorName}
            />
          )}
        </section>

        {/* 지도 하단: 스크롤되는 맛집 그리드 카드 목록 영역 */}
        <section className="w-full flex flex-col gap-3.5">
          <div className="flex justify-between items-center px-1">
            <h2 className="text-sm font-bold text-slate-500 flex items-center gap-1.5 m-0">
              🍽️ 주변 맛집 결과 목록
              <span className="text-xs bg-slate-200/80 text-slate-600 px-2.5 py-0.5 rounded-full">
                {Math.min(visibleCount, places.length)} / {places.length}곳 노출 중
              </span>
            </h2>
            {isFetching && (
              <div className="flex items-center gap-1.5 text-xs text-blue-600 font-medium">
                <div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-blue-600"></div>
                <span>조회 중...</span>
              </div>
            )}
          </div>

          {/* 스켈레톤, 에러 또는 카드 그리드 컨테이너 */}
          {geoLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="p-4 bg-white rounded-xl border border-slate-200/50 animate-pulse flex flex-col gap-3">
                  <div className="h-4 bg-slate-200 rounded w-2/3"></div>
                  <div className="space-y-1.5">
                    <div className="h-3 bg-slate-200 rounded w-full"></div>
                    <div className="h-3 bg-slate-200 rounded w-1/2"></div>
                  </div>
                </div>
              ))}
            </div>
          ) : fetchError ? (
            <div className="p-8 text-center text-red-500 bg-red-50 rounded-xl border border-red-100 flex flex-col gap-2">
              <span className="text-2xl">⚠️</span>
              <p className="text-sm font-semibold m-0">{fetchError}</p>
            </div>
          ) : places.length === 0 ? (
            <div className="p-12 text-center text-slate-400 bg-white rounded-xl border border-slate-200/60 flex flex-col items-center justify-center gap-3.5 shadow-sm">
              <span className="text-3xl">🧐</span>
              {debouncedSearchQuery ? (
                <>
                  <p className="text-sm font-semibold text-slate-700 m-0">
                    주변 {searchRadius >= 10000 ? '10km' : '3km'} 내에 &apos;{debouncedSearchQuery}&apos; 검색 결과가 없습니다.
                  </p>
                  {searchRadius < 10000 && (
                    <button
                      onClick={() => setSearchRadius(10000)}
                      className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl shadow border-0 cursor-pointer transition-all duration-200 hover:scale-105"
                    >
                      🗺️ 반경 넓혀 검색하기 (10km)
                    </button>
                  )}
                </>
              ) : (
                <>
                  <p className="text-sm font-medium m-0">주변 1km 내에 등록된 맛집이 없습니다.</p>
                  <p className="text-xs text-slate-300 m-0">카테고리를 바꾸거나 다른 곳에서 조회해 보세요.</p>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {visiblePlaces.map((place) => (
                <PlaceCard
                  key={place.id}
                  place={place}
                  isSelected={selectedPlaceId === place.id}
                  isFavorite={favoriteIds.has(place.id)}
                  onClick={() => {
                    setSelectedPlaceId(place.id);
                  }}
                  onToggleFavorite={() => handleToggleFavorite(place)}
                />
              ))}
            </div>
          )}

          {/* 리스트 하단: 더보기 버튼 (더 가져올 맛집이 존재할 때만 표시) */}
          {!geoLoading && visibleCount < places.length && (
            <div className="flex justify-center items-center mt-4 w-full">
              <button
                onClick={() => setVisibleCount(prev => prev + 10)}
                className="px-6 py-3 bg-white hover:bg-slate-50 text-slate-700 hover:text-blue-600 font-extrabold text-sm rounded-xl border border-slate-200 hover:border-blue-200 shadow-sm hover:shadow transition-all duration-200 cursor-pointer flex items-center gap-1.5"
              >
                ➕ 더보기 ({Math.min(visibleCount, places.length)}/{places.length})
              </button>
            </div>
          )}
        </section>

      </div>
    </main>
  );
}
