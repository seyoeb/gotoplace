'use client';

import { useEffect, useState } from 'react';

interface WeatherInfo {
  temp: number;
  status: 'rain' | 'hot' | 'cold' | 'normal';
  description: string;
  categories: string[];
  message: string;
}

interface WeatherSectionProps {
  latitude: number | null;
  longitude: number | null;
  onSelectCategory: (category: string) => void;
}

export default function WeatherSection({ latitude, longitude, onSelectCategory }: WeatherSectionProps) {
  const [weather, setWeather] = useState<WeatherInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!latitude || !longitude) return;

    const fetchWeather = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/weather?lat=${latitude}&lon=${longitude}`);
        if (!response.ok) {
          throw new Error('날씨 정보를 가져오는 데 실패했습니다.');
        }
        const data = await response.json();
        setWeather(data);
      } catch (err: unknown) {
        console.error('날씨 데이터 로드 오류:', err);
        const errorMessage = err instanceof Error ? err.message : '날씨 정보를 불러오는 중 에러 발생';
        setError(errorMessage);
      } finally {
        setLoading(false);
      }
    };

    fetchWeather();
  }, [latitude, longitude]);

  if (loading) {
    return (
      <div className="w-full p-5 bg-white rounded-2xl border border-slate-200/60 shadow-sm animate-pulse flex flex-col gap-3">
        <div className="h-4 bg-slate-200 rounded w-1/4 animate-pulse"></div>
        <div className="h-6 bg-slate-200 rounded w-2/3 animate-pulse"></div>
      </div>
    );
  }

  if (error || !weather) {
    return null; // 날씨 에러나 정보 없을 시 화면을 방해하지 않고 가림
  }

  // 날씨 상태별 배경 스타일 및 아이콘 설정
  const themeMap = {
    rain: {
      gradient: 'from-slate-700 to-slate-900 text-white',
      icon: '🌧️',
      title: '비/눈 오는 날 맞춤 추천',
    },
    hot: {
      gradient: 'from-orange-500 to-rose-600 text-white',
      icon: '☀️',
      title: '무더운 날 맞춤 추천',
    },
    cold: {
      gradient: 'from-sky-400 to-indigo-600 text-white',
      icon: '❄️',
      title: '추운 날 맞춤 추천',
    },
    normal: {
      gradient: 'from-emerald-400 to-teal-600 text-white',
      icon: '🌈',
      title: '기분 좋은 날 맞춤 추천',
    },
  };

  const theme = themeMap[weather.status] || themeMap.normal;

  return (
    <div className={`w-full p-6 rounded-2xl bg-gradient-to-r ${theme.gradient} shadow-md flex flex-col md:flex-row justify-between items-start md:items-center gap-4 transition-all duration-300 animate-fadeIn`}>
      <div className="flex flex-col gap-1">
        <span className="text-[10px] font-bold bg-white/20 px-2.5 py-0.5 rounded-full w-fit">
          {theme.title} ({weather.temp.toFixed(1)}°C, {weather.description})
        </span>
        <h3 className="text-base md:text-lg font-extrabold tracking-tight mt-1 flex items-center gap-2 m-0 text-white">
          <span className="text-xl shrink-0">{theme.icon}</span>
          <span>{weather.message}</span>
        </h3>
      </div>
      
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <span className="text-xs font-semibold text-white/80">추천 카테고리:</span>
        {weather.categories.map((cat) => (
          <button
            key={cat}
            onClick={() => onSelectCategory(cat)}
            className="px-3 py-1.5 bg-white text-slate-800 hover:text-blue-600 hover:bg-slate-50 font-bold text-xs rounded-xl shadow-sm hover:shadow transition-all duration-200 border-0 cursor-pointer flex items-center gap-1"
          >
            🔍 {cat}
          </button>
        ))}
      </div>
    </div>
  );
}
