'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/utils/supabase/client';
import { User } from '@supabase/supabase-js';
import PlaceCard from '@/components/PlaceCard';
import { KakaoPlace } from '@/components/KakaoMap';
import Link from 'next/link';

interface DBFavorite {
  restaurant_id: string;
  restaurants: {
    id: string;
    name: string;
    category: string;
    latitude: number;
    longitude: number;
    address: string;
    place_url: string;
  } | null;
}

export default function FavoritesPage() {
  const supabase = createClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [favorites, setFavorites] = useState<KakaoPlace[]>([]);
  const [fetchingFavs, setFetchingFavs] = useState(false);

  const fetchFavorites = async (currentUser: User) => {
    setFetchingFavs(true);
    try {
      const res = await fetch(`/api/favorites?userId=${encodeURIComponent(currentUser.id)}&t=${Date.now()}`);
      if (!res.ok) throw new Error('서버 조회 에러');

      const resData = await res.json();
      if (resData.success && resData.data) {
        const rawList = resData.data as unknown as DBFavorite[];
        const mappedList: KakaoPlace[] = rawList
          .filter(item => item.restaurants !== null)
          .map(item => {
            const r = item.restaurants!;
            return {
              id: r.id,
              place_name: r.name,
              category_name: `음식점 > ${r.category}`,
              phone: '',
              address_name: r.address || '',
              road_address_name: r.address || '',
              x: r.longitude.toString(),
              y: r.latitude.toString(),
              place_url: r.place_url || '',
              distance: '0',
            };
          });
        setFavorites(mappedList);
      } else {
        console.error('찜 목록 로드 실패:', resData.error);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setFetchingFavs(false);
    }
  };

  useEffect(() => {
    const checkUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
      setLoading(false);
      if (user) {
        fetchFavorites(user);
      }
    };
    checkUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
      if (session?.user) {
        fetchFavorites(session.user);
      } else {
        setFavorites([]);
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase]);

  const handleToggleFavorite = async (place: KakaoPlace) => {
    if (!user) return;

    // 찜 해제만 지원 (이 화면에서는 찜 삭제 액션 - 서버 API 호출로 RLS 우회)
    try {
      const res = await fetch(`/api/favorites?userId=${encodeURIComponent(user.id)}&restaurantId=${encodeURIComponent(place.id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setFavorites(prev => prev.filter(item => item.id !== place.id));
      } else {
        const errData = await res.json();
        console.error('찜 삭제 에러:', errData.error);
      }
    } catch (err) {
      console.error('찜 삭제 네트워크 에러:', err);
    }
  };

  const handleLogin = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'kakao',
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=/favorites`,
      },
    });
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center py-20 bg-slate-50">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div>
        <span className="text-sm text-slate-400 mt-4 font-semibold">사용자 인증 정보를 확인하고 있습니다...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex-1 flex flex-col justify-center items-center py-24 px-6 bg-slate-50 text-center">
        <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center text-3xl mb-4 shadow-sm animate-bounce">
          🔒
        </div>
        <h2 className="text-xl font-extrabold text-slate-800 m-0">로그인이 필요한 서비스입니다</h2>
        <p className="text-sm text-slate-400 mt-2 mb-6 max-w-sm">
          찜한 맛집 목록을 관리하고 나만의 컬렉션을 보시려면 카카오 로그인을 완료해 주세요.
        </p>
        <button
          onClick={handleLogin}
          className="px-6 py-3 bg-[#FEE500] hover:bg-[#FDD835] text-[#191919] font-bold text-sm rounded-xl shadow-md hover:shadow-lg transition-all duration-200 flex items-center gap-2 border-0 cursor-pointer"
        >
          💬 카카오 로그인 시작하기
        </button>
      </div>
    );
  }

  return (
    <main className="flex-1 flex flex-col w-full bg-slate-50 text-slate-800 pb-16">
      <div className="w-full max-w-7xl mx-auto px-4 md:px-6 py-6 flex flex-col gap-6">
        
        {/* 상단 타이틀 영역 */}
        <div className="flex justify-between items-center border-b border-slate-200/60 pb-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-xl font-extrabold text-slate-800 m-0 flex items-center gap-2">
              ❤️ 내 리스트 
              <span className="text-xs bg-red-100 text-red-600 px-2.5 py-0.5 rounded-full font-bold">
                {favorites.length}곳
              </span>
            </h2>
            <p className="text-xs text-slate-400 m-0">내가 찜한 부산 서면 주변 맛집 목록입니다.</p>
          </div>
          <Link
            href="/"
            className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1 no-underline"
          >
            ← 홈으로 돌아가기
          </Link>
        </div>

        {/* 찜한 리스트 카드 그리드 */}
        {fetchingFavs ? (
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
        ) : favorites.length === 0 ? (
          <div className="p-16 text-center text-slate-400 bg-white rounded-2xl border border-slate-200/60 flex flex-col justify-center items-center gap-3 shadow-sm max-w-md mx-auto mt-8">
            <span className="text-4xl">🤍</span>
            <h3 className="text-base font-extrabold text-slate-700 m-0">아직 찜한 맛집이 없습니다</h3>
            <p className="text-xs text-slate-400 m-0">
              마음에 드는 맛집 카드 우측 상단의 하트 아이콘을 눌러 나만의 맛집 리스트를 만들어보세요!
            </p>
            <Link
              href="/"
              className="mt-3 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow transition-all duration-200 no-underline"
            >
              맛집 보러 가기
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 animate-fadeIn">
            {favorites.map((place) => (
              <PlaceCard
                key={place.id}
                place={place}
                isSelected={false}
                isFavorite={true}
                onClick={() => {
                  // 카드 상세 링크로 넘어가거나 홈에서 포커싱하게 할 수 있음. 여기서는 찜 해제용으로도 사용.
                }}
                onToggleFavorite={() => handleToggleFavorite(place)}
              />
            ))}
          </div>
        )}

      </div>
    </main>
  );
}
