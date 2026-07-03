'use client';

import { useState, useEffect } from 'react';
import { KakaoPlace } from './KakaoMap';

interface MenuRouletteProps {
  places: KakaoPlace[]; // 대시보드에서 불러온 현재 주변 맛집 풀
  onSelectPlace: (placeId: string) => void; // 선정 맛집 지도 포커스 연동용 콜백
}

// 룰렛용 카테고리 정의 (전체 및 필터 카테고리)
const ROULETTE_CATEGORIES = ['전체', '한식', '일식', '중식', '양식', '카페', '술집'];

/**
 * 오늘 뭐 먹지? 맛집 랜덤 룰렛 컴포넌트
 * 
 * 카테고리를 고르고 돌리기 버튼을 클릭하면
 * 현재 불러온 주변 맛집 중에서 비결정적(Math.random)으로 빠르게 셔플링하여
 * 최종 당첨 식당 1곳을 역동적인 룰렛 이펙트로 점지해 줍니다.
 */
export default function MenuRoulette({ places, onSelectPlace }: MenuRouletteProps) {
  const [mounted, setMounted] = useState<boolean>(false);
  const [selectedCat, setSelectedCat] = useState<string>('전체');
  const [isSpinning, setIsSpinning] = useState<boolean>(false);
  const [spinningName, setSpinningName] = useState<string>('???');
  const [chosenPlace, setChosenPlace] = useState<KakaoPlace | null>(null);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);

  // 룰렛에 쓰일 대상 후보 필터링 헬퍼 함수
  const getFilteredCandidates = (): KakaoPlace[] => {
    if (selectedCat === '전체') return places;
    
    // 카카오 카테고리(category_name) 텍스트 매칭 검색 수행
    // 예: "음식점 > 한식 > 육류,고기" 에서 "한식" 매칭 판정
    return places.filter(p => 
      p.category_name.includes(selectedCat) || 
      p.address_name.includes(selectedCat)
    );
  };

  const handleSpin = () => {
    const candidates = getFilteredCandidates();
    
    // 예외 처리: 후보가 없는 경우 경고 알림 후 룰렛 정지
    if (candidates.length === 0) {
      setAlertMessage(`현재 주변 1km 내에 [${selectedCat}] 맛집이 보이지 않습니다. 다른 종류를 골라보세요!`);
      setChosenPlace(null);
      return;
    }

    setAlertMessage(null);
    setChosenPlace(null);
    setIsSpinning(true);

    const duration = 1800; // 룰렛 총 구동 시간 (1.8초)
    const intervalTime = 70; // 회전 속도 조절 (70ms)

    // 타이머 1: 텍스트 롤링 슬롯머신 효과 연출
    const spinInterval = setInterval(() => {
      const tempIndex = Math.floor(Math.random() * candidates.length);
      setSpinningName(candidates[tempIndex].place_name);
    }, intervalTime);

    // 타이머 2: 구동 시간 만료 시 멈춤 및 최종 점지
    setTimeout(() => {
      clearInterval(spinInterval);
      
      // 비결정적 Math.random() 기반 최종 인덱스 계산
      const finalIndex = Math.floor(Math.random() * candidates.length);
      const targetPlace = candidates[finalIndex];
      
      setChosenPlace(targetPlace);
      setIsSpinning(false);
      setSpinningName(targetPlace.place_name);
    }, duration);
  };

  // 경고 얼럿 발생 시 3초 후 자동 해제
  useEffect(() => {
    import('react').then(({ startTransition }) => {
      startTransition(() => {
        setMounted(true);
      });
    });
  }, []);

  useEffect(() => {
    if (alertMessage) {
      const timer = setTimeout(() => setAlertMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [alertMessage]);

  if (!mounted) {
    return (
      <section className="w-full bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col gap-4 shadow-sm">
        <div className="flex flex-col gap-2">
          <h2 className="text-sm font-bold text-slate-500 flex items-center gap-1.5 animate-pulse">
            🎰 오늘 뭐 먹지? 메뉴 룰렛
          </h2>
          <div className="h-8 bg-slate-100 rounded-lg animate-pulse w-full" />
        </div>
        <div className="flex items-center gap-4 bg-slate-50/50 rounded-xl p-4 border border-slate-100 animate-pulse">
          <div className="flex-1 h-16 bg-slate-100 rounded-lg" />
          <div className="w-32 h-16 bg-slate-200 rounded-lg" />
        </div>
      </section>
    );
  }

  return (
    <section className="w-full bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col gap-4 shadow-sm">
      {/* 타이틀 및 카테고리 칩 목록 */}
      <div className="flex flex-col gap-2">
        <h2 className="text-sm font-bold text-slate-500 flex items-center gap-1.5">
          🎰 오늘 뭐 먹지? 메뉴 룰렛
        </h2>
        
        {/* 카테고리 칩 가로 스크롤 */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {ROULETTE_CATEGORIES.map((cat) => {
            const isChipActive = selectedCat === cat;
            return (
              <button
                key={cat}
                disabled={isSpinning}
                onClick={() => {
                  setSelectedCat(cat);
                  setChosenPlace(null);
                  setSpinningName('???');
                }}
                className={`
                  px-3 py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer shrink-0
                  ${
                    isChipActive
                      ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                      : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600'
                  }
                  ${isSpinning ? 'opacity-50 cursor-not-allowed' : ''}
                `}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* 중앙 룰렛판 및 버튼 */}
      <div className="flex flex-col sm:flex-row items-center gap-4 bg-slate-50/50 rounded-xl p-4 border border-slate-100">
        
        {/* 룰렛 디스플레이 박스 */}
        <div className="flex-1 w-full h-16 bg-slate-900 text-white rounded-lg border-2 border-slate-800 flex items-center justify-center relative overflow-hidden shadow-inner font-bold text-lg px-4 text-center">
          {/* 장식용 프레임 라인 */}
          <div className="absolute inset-x-0 h-[1px] bg-red-500/20 top-1/2 -translate-y-1/2 pointer-events-none" />
          
          <span className={`${isSpinning ? 'animate-bounce text-yellow-400' : 'text-white'}`}>
            {spinningName}
          </span>
        </div>

        {/* 룰렛 시작 버튼 */}
        <button
          onClick={handleSpin}
          disabled={!mounted || isSpinning || places.length === 0}
          className={`
            w-full sm:w-auto px-6 py-4 rounded-lg font-bold text-sm text-white bg-blue-600 hover:bg-blue-700 transition-all shadow cursor-pointer shrink-0 flex justify-center items-center gap-1.5
            ${(!mounted || isSpinning || places.length === 0) ? 'bg-slate-300 border-slate-300 text-slate-500 cursor-not-allowed shadow-none' : ''}
          `}
        >
          {!mounted ? (
            <>⏳ 로딩 중...</>
          ) : isSpinning ? (
            <>⏳ 점지하는 중...</>
          ) : (
            <>🎰 룰렛 돌리기</>
          )}
        </button>
      </div>

      {/* 경고 알림 팝업 */}
      {alertMessage && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold px-3 py-2.5 rounded-lg text-center animate-pulse">
          {alertMessage}
        </div>
      )}

      {/* 최종 점지 결과 카드 노출 */}
      {chosenPlace && !isSpinning && (
        <div className="bg-blue-50/40 border border-blue-200/60 rounded-xl p-4 flex flex-col gap-2.5 animate-fadeIn">
          <div className="flex justify-between items-start gap-2">
            <div>
              <span className="text-[10px] font-bold bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">
                🎉 오늘의 점지 맛집!
              </span>
              <h3 className="font-extrabold text-slate-800 text-base mt-1.5">
                {chosenPlace.place_name}
              </h3>
            </div>
            
            <button
              onClick={() => onSelectPlace(chosenPlace.id)}
              className="text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-lg shadow transition-colors cursor-pointer"
            >
              🗺️ 지도에서 확인
            </button>
          </div>
          
          <div className="flex flex-col gap-1 text-xs text-slate-500 pt-1.5 border-t border-blue-100/50">
            <p>📍 {chosenPlace.road_address_name || chosenPlace.address_name}</p>
            <div className="flex justify-between items-center mt-1">
              <span className="font-bold text-blue-600">거리: {chosenPlace.distance}m</span>
              <a
                href={chosenPlace.place_url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-slate-400 hover:text-blue-600 hover:underline"
              >
                길찾기 외부 연결 ↗
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
