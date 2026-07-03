'use client';

import { useEffect, useState } from 'react';

// 오늘의 추천 API 응답 규격 정의
interface DailyPickItem {
  id: string;
  pickDate: string;
  reason: string;
  restaurant: {
    id: string;
    name: string;
    category: string;
    rating: number;
    reviewCount: number;
    address: string;
    placeUrl: string;
    latitude: number;
    longitude: number;
  };
}

/**
 * 오늘의 추천 (Daily Picks) 섹션 컴포넌트
 * 
 * 자정 또는 폴백 작동으로 엄선된 오늘의 추천 맛집 3곳을
 * 50% 그리드 폭 내에 깔끔하게 맞물리는 컴팩트 세로 리스트형 카드로 시각화합니다.
 */
export default function DailyPickSection() {
  const [picks, setPicks] = useState<DailyPickItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadDailyPicks = async () => {
      try {
        const res = await fetch('/api/daily-picks');
        if (!res.ok) {
          throw new Error('오늘의 추천 데이터를 조회하는 데 실패했습니다.');
        }
        const data = await res.json();
        if (data.success) {
          setPicks(data.picks || []);
        } else {
          throw new Error(data.error || '알 수 없는 에러가 발생했습니다.');
        }
      } catch (err: unknown) {
        console.error(err);
        const errMsg = err instanceof Error ? err.message : '네트워크 오류가 발생했습니다.';
        setError(errMsg);
      } finally {
        setLoading(false);
      }
    };

    loadDailyPicks();
  }, []);

  if (loading) {
    return (
      <div className="w-full bg-white rounded-2xl border border-slate-200/60 p-5 flex flex-col gap-3.5 shadow-sm animate-pulse h-full min-h-[300px]">
        <div className="h-4 bg-slate-200 rounded w-1/3"></div>
        <div className="flex flex-col gap-2.5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-16 bg-slate-100 rounded-xl"></div>
          ))}
        </div>
      </div>
    );
  }

  if (error || picks.length === 0) {
    return null; // 데이터 로드에 실패하면 조용히 노출시키지 않습니다. (대시보드 미관용)
  }

  return (
    <section className="w-full bg-gradient-to-br from-blue-50/40 via-indigo-50/10 to-white rounded-2xl border border-blue-100/50 p-5 flex flex-col gap-3.5 shadow-sm h-full justify-between min-h-[300px]">
      {/* 타이틀 영역 */}
      <div className="flex justify-between items-center">
        <h2 className="text-sm font-bold text-slate-700 flex items-center gap-1.5 m-0">
          ✨ 오늘의 추천 맛집
          <span className="text-[9px] font-bold bg-indigo-100 text-indigo-600 px-2 py-0.5 rounded">
            KST 자정 리셋
          </span>
        </h2>
      </div>

      {/* 추천 카드 리스트 (세로 배열로 콤팩트화) */}
      <div className="flex flex-col gap-2.5 flex-1 justify-center">
        {picks.map((item) => {
          const r = item.restaurant;
          return (
            <div
              key={item.id}
              className="p-3.5 rounded-xl border border-indigo-100/30 bg-white hover:bg-indigo-50/10 transition-all duration-200 shadow-sm flex flex-col gap-2 group"
            >
              {/* 카드 상단: 식당명 및 카테고리 배지 */}
              <div className="flex justify-between items-center gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="font-extrabold text-slate-800 group-hover:text-blue-600 transition-colors duration-200 text-sm line-clamp-1 m-0">
                    {r.name}
                  </h3>
                  <span className="text-[9px] font-bold bg-indigo-50 text-indigo-500 border border-indigo-100/50 px-1.5 py-0.5 rounded shrink-0">
                    {r.category}
                  </span>
                </div>
                <a
                  href={r.placeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[10px] text-slate-400 group-hover:text-indigo-600 font-bold hover:underline shrink-0"
                >
                  길찾기 →
                </a>
              </div>

              {/* 카드 하단: 핵심 추천 사유 */}
              <div className="bg-indigo-50/30 border border-indigo-100/10 rounded-lg p-2 text-[11px] text-indigo-600 font-medium flex items-center gap-1.5">
                <span className="text-xs shrink-0">💡</span>
                <span className="line-clamp-1">{item.reason}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
