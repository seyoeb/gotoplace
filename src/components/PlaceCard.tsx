'use client';

import { KakaoPlace } from './KakaoMap';
import { handleCatchtableClick } from '@/utils/toast';

interface PlaceCardProps {
  place: KakaoPlace;          // 식당 정보 데이터
  isSelected: boolean;        // 현재 카드 선택 여부 (지도 마커 포커싱용)
  onClick: () => void;        // 카드 클릭 시 호출될 콜백
  isFavorite: boolean;        // 찜 여부
  onToggleFavorite: (e: React.MouseEvent) => void; // 찜 클릭 핸들러
  onDetailClick?: () => void; // 상세로 분류되는 카카오맵 보기 클릭 시 호출될 콜백
}

/**
 * 맛집 카드 정보 컴포넌트
 * 
 * 특정 맛집의 이름, 상세 주소, 카테고리, 거리를 세련된 프리미엄 카드 레이아웃으로 시각화합니다.
 * 찜하기 기능(하트 버튼)과 클릭 피드백 마이크로 인터랙션을 제공합니다.
 */
export default function PlaceCard({
  place,
  isSelected,
  onClick,
  isFavorite,
  onToggleFavorite,
  onDetailClick,
}: PlaceCardProps) {
  // 카카오 카테고리 구조에서 가장 말단(상세) 명칭만 추출합니다.
  // 예: "음식점 > 한식 > 육류,고기" -> "육류,고기"
  const detailCategory = place.category_name.split(' > ').pop() || '음식점';

  return (
    <div
      onClick={() => {
        onClick();
        if (onDetailClick) onDetailClick(); // 카드 전체 클릭 시에도 최근 본 맛집 등록
      }}
      className={`
        p-4 rounded-xl border transition-all duration-300 cursor-pointer flex flex-col gap-2 relative group
        ${
          isSelected
            ? 'bg-blue-50/60 border-blue-300 shadow-sm shadow-blue-500/5 ring-1 ring-blue-300'
            : 'bg-white hover:bg-slate-50/80 border-slate-200/80 hover:border-slate-300 shadow-sm hover:shadow'
        }
      `}
    >
      {/* 상단 헤더: 이름 & 카테고리 분류 및 찜 토글 */}
      <div className="flex justify-between items-start gap-2">
        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
          <h3 className="font-bold text-slate-800 text-base line-clamp-1 m-0">
            {place.place_name}
          </h3>
          <span className="text-[10px] text-slate-400 font-medium">
            {detailCategory}
          </span>
        </div>
        
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(e);
          }}
          className="text-base bg-transparent border-0 cursor-pointer p-1 transition-transform duration-200 hover:scale-125 shrink-0 flex items-center justify-center"
          title={isFavorite ? '찜 취소' : '찜하기'}
        >
          {isFavorite ? '❤️' : '🤍'}
        </button>
      </div>

      {/* 중단 상세 정보: 도로명 주소 & 연락처 */}
      <div className="flex flex-col gap-0.5 text-xs text-slate-500">
        <p className="line-clamp-1 m-0">{place.road_address_name || place.address_name}</p>
        {place.phone && <p className="text-slate-400 font-mono m-0">{place.phone}</p>}
      </div>

      {/* 하단 푸터: 거리 표시 & 캐치테이블 검색 & 카카오맵 외부 링크 */}
      <div className="flex justify-between items-center mt-1 border-t border-slate-100 pt-2 text-xs">
        <span className="font-semibold text-blue-600">
          {parseInt(place.distance, 10) >= 1000
            ? `${(parseInt(place.distance, 10) / 1000).toFixed(1)}km`
            : `${place.distance}m`}
        </span>
        
        <div className="flex items-center gap-3">
          <a
            href="https://app.catchtable.co.kr"
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              handleCatchtableClick(e, place.place_name);
            }}
            className="text-slate-400 hover:text-slate-600 transition-colors py-1.5 px-2"
          >
            캐치테이블에서 찾기 ↗
          </a>
          <a
            href={place.place_url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation(); // 카드 전체 클릭 방지
              if (onDetailClick) onDetailClick(); // 링크 클릭 시 최근 본 맛집 등록
            }}
            className="text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-0.5 hover:underline"
          >
            카카오맵 보기 →
          </a>
        </div>
      </div>
    </div>
  );
}
