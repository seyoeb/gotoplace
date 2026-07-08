import React from 'react';

declare global {
  interface Window {
    handleCatchtableClick?: (
      e: React.MouseEvent | Event | { stopPropagation?: () => void } | null | undefined,
      placeName: string
    ) => Promise<void>;
  }
}

/**
 * 캐치테이블 검색 단순화 유틸리티 및 토스트 알림 헬퍼
 */
export const handleCatchtableClick = async (
  e: React.MouseEvent | Event | { stopPropagation?: () => void } | null | undefined,
  placeName: string
) => {
  if (e && typeof e.stopPropagation === 'function') {
    e.stopPropagation();
  }
  
  let copied = false;
  try {
    await navigator.clipboard.writeText(placeName);
    copied = true;
  } catch (err) {
    console.error('Clipboard copy failed:', err);
  }
  
  if (typeof document !== 'undefined') {
    const toastId = 'catchtable-toast';
    let toast = document.getElementById(toastId);
    if (!toast) {
      toast = document.createElement('div');
      toast.id = toastId;
      toast.style.position = 'fixed';
      toast.style.bottom = '32px';
      toast.style.left = '50%';
      toast.style.transform = 'translateX(-50%) translateY(10px)';
      toast.style.backgroundColor = '#1e293b'; // slate-800
      toast.style.color = '#ffffff';
      toast.style.padding = '12px 20px';
      toast.style.borderRadius = '12px';
      toast.style.fontSize = '13px';
      toast.style.fontWeight = '500';
      toast.style.zIndex = '9999';
      toast.style.boxShadow = '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)';
      toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      toast.style.opacity = '0';
      toast.style.pointerEvents = 'none';
      document.body.appendChild(toast);
    }

    toast.textContent = copied 
      ? `'${placeName}' 복사됨 — 캐치테이블에서 붙여넣어 검색하세요` 
      : '캐치테이블로 이동합니다';
    
    // 레이아웃 갱신 후 애니메이션 적용
    setTimeout(() => {
      if (toast) {
        toast.style.opacity = '1';
        toast.style.transform = 'translateX(-50%) translateY(0)';
      }
    }, 10);

    setTimeout(() => {
      if (toast) {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(-50%) translateY(10px)';
      }
    }, 2500);
  }
};

// 브라우저 환경에서 KakaoMap의 인포윈도우(HTML 문자열) 바인딩을 위해 전역 window 객체에 등록합니다.
if (typeof window !== 'undefined') {
  window.handleCatchtableClick = handleCatchtableClick;
}
