'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/utils/supabase/client';
import { User } from '@supabase/supabase-js';
import Link from 'next/link';
import { useGeolocation } from '@/hooks/useGeolocation';

interface WeatherInfo {
  temp: number;
  status: 'rain' | 'hot' | 'cold' | 'normal';
  description: string;
  categories: string[];
  message: string;
}

/**
 * 공통 네비게이션 헤더 컴포넌트
 * 
 * 📍 어디로 갈래? 로고 타이틀 바로 옆에 실시간 날씨 데이터 기반 컴팩트 추천 배지를 띄웁니다.
 * 카카오 로그인/로그아웃 및 내 찜 목록 바로가기 기능을 제공합니다.
 */
export default function Header() {
  const supabase = createClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // 실시간 날씨 연동용 상태 및 위치 조회 훅
  const { coords, loading: geoLoading } = useGeolocation();
  const [weather, setWeather] = useState<WeatherInfo | null>(null);

  useEffect(() => {
    const fetchUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);
      setLoading(false);
    };

    fetchUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase]);

  // 실시간 날씨 데이터 로드
  useEffect(() => {
    if (geoLoading || !coords.latitude || !coords.longitude) return;

    fetch(`/api/weather?lat=${coords.latitude}&lon=${coords.longitude}`)
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => setWeather(data))
      .catch((err) => console.error('헤더 날씨 로드 실패:', err));
  }, [coords.latitude, coords.longitude, geoLoading]);

  const handleLogin = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'kakao',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    window.location.assign('/');
  };

  // 날씨 추천 카테고리 클릭 시 URL 파라미터 갱신을 통해 필터링 동기화
  const handleCategoryClick = (cat: string) => {
    window.location.assign(`/?category=${encodeURIComponent(cat)}`);
  };

  // 날씨 상태별 이모지 맵
  const weatherIcons = {
    rain: '🌧️',
    hot: '☀️',
    cold: '❄️',
    normal: '🌈',
  };

  const weatherIcon = weather ? (weatherIcons[weather.status] || '🌈') : '🌈';

  return (
    <header className="sticky top-0 z-50 w-full bg-white/80 backdrop-blur-md border-b border-slate-200/60 py-4 px-6 flex justify-between items-center shadow-sm">
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-3">
          <Link href="/" className="no-underline">
            <h1 className="text-xl font-extrabold text-blue-600 tracking-tight flex items-center gap-1.5 cursor-pointer m-0">
              📍 어디로 갈래? <span className="text-xs font-semibold bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full">Go To Place</span>
            </h1>
          </Link>
          
          {/* 헤더 통합 미니 날씨 추천 배지 */}
          {weather && (
            <div className="hidden lg:flex items-center gap-2 bg-slate-50 border border-slate-200/40 rounded-xl px-3 py-1 text-xs text-slate-600 font-bold shadow-sm animate-fadeIn">
              <span>{weatherIcon}</span>
              <span>{weather.temp.toFixed(1)}°C {weather.description}</span>
              <span className="text-slate-300">|</span>
              <span className="text-slate-500 font-medium">{weather.message}</span>
              <span className="text-slate-300">|</span>
              <span className="text-slate-400 font-medium mr-1">추천:</span>
              <div className="flex gap-1">
                {weather.categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => handleCategoryClick(cat)}
                    className="px-2 py-0.5 bg-blue-50 text-blue-600 hover:bg-blue-600 hover:text-white rounded border-0 font-extrabold text-[10px] cursor-pointer transition-all duration-200"
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <p className="text-[11px] text-slate-400 m-0">내 위치 반경 1km 맛집 탐색기</p>
      </div>

      <div className="flex items-center gap-3">
        {loading ? (
          <div className="h-8 w-20 bg-slate-100 rounded-lg animate-pulse" />
        ) : user ? (
          <div className="flex items-center gap-3">
            <Link 
              href="/favorites" 
              className="text-xs font-bold text-slate-600 hover:text-blue-600 transition-colors duration-200 border border-slate-200 hover:border-blue-200 rounded-lg px-3 py-1.5 bg-white shadow-sm flex items-center gap-1 no-underline"
            >
              ❤️ 내 리스트
            </Link>
            
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-xl px-2.5 py-1">
              {user.user_metadata?.avatar_url && (
                <img
                  src={user.user_metadata.avatar_url}
                  alt="profile"
                  className="w-6 h-6 rounded-full object-cover border border-slate-200"
                />
              )}
              <span className="text-xs font-semibold text-slate-700">
                {user.user_metadata?.full_name || '사용자'}
              </span>
            </div>
            
            <button
              onClick={handleLogout}
              className="text-xs font-medium text-slate-400 hover:text-red-500 transition-colors duration-200 bg-transparent border-0 cursor-pointer"
            >
              로그아웃
            </button>
          </div>
        ) : (
          <button
            onClick={handleLogin}
            className="px-4 py-2 bg-[#FEE500] hover:bg-[#FDD835] text-[#191919] font-bold text-xs rounded-xl shadow-sm hover:shadow transition-all duration-200 flex items-center gap-1.5 border-0 cursor-pointer"
          >
            💬 카카오 로그인
          </button>
        )}
      </div>
    </header>
  );
}
