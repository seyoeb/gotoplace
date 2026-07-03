'use client';

interface CategoryTabsProps {
  selectedCategory: string; // 현재 선택된 활성 카테고리 상태값
  onChangeCategory: (category: string) => void; // 카테고리 스위칭 이벤트 콜백
}

// 명세서에 규정된 8대 카테고리 리스트 정의
const CATEGORY_ITEMS = [
  '전체',
  '한식',
  '일식',
  '중식',
  '양식',
  '카페',
  '디저트',
  '술집',
];

/**
 * 맛집 카테고리 선택 가로 스크롤 탭 바
 * 
 * 모바일 및 데스크탑 화면에서 가로 슬라이드가 가능하며,
 * 선택된 카테고리를 직관적인 컬러 칩으로 강조해 줍니다.
 */
export default function CategoryTabs({
  selectedCategory,
  onChangeCategory,
}: CategoryTabsProps) {
  return (
    <div className="w-full overflow-x-auto pb-2 scrollbar-none flex gap-2 border-b border-slate-100/80">
      <div className="flex gap-2 min-w-max px-1">
        {CATEGORY_ITEMS.map((category) => {
          const isActive = selectedCategory === category;
          
          return (
            <button
              key={category}
              onClick={() => onChangeCategory(category)}
              className={`
                px-4 py-2 text-sm font-semibold rounded-full transition-all duration-300 cursor-pointer
                ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20 scale-[1.03]'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200/50'
                }
              `}
            >
              {category}
            </button>
          );
        })}
      </div>
    </div>
  );
}
