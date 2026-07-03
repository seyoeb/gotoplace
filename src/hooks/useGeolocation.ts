import { useState, useEffect } from 'react';

// 위도 및 경도 정보 구조 정의
export interface GeoCoords {
  latitude: number;
  longitude: number;
}

// 훅이 반환할 데이터 상태 타입
export interface GeolocationState {
  coords: GeoCoords;
  error: string | null;
  loading: boolean;
}

// 1. 권한 거부 및 획득 실패 시 폴백할 기본 위치: 부산 서면역 사거리 좌표
const DEFAULT_FALLBACK_COORDS: GeoCoords = {
  latitude: 35.1585,
  longitude: 129.0596,
};

/**
 * 브라우저 Geolocation API 기반 위치 조회 커스텀 훅
 * 
 * 사용자의 실시간 위도/경도를 조회하며, 위치 권한이 없거나 에러가 날 경우
 * 부산 서면 좌표를 기본 좌표로 설정하여 중단 없이 웹앱이 작동하도록 합니다.
 */
export function useGeolocation(): GeolocationState {
  const [state, setState] = useState<GeolocationState>({
    coords: DEFAULT_FALLBACK_COORDS,
    error: null,
    loading: true,
  });

  useEffect(() => {
    // 2. 브라우저가 위치 조회를 지원하지 않는 경우 예외 처리
    if (!navigator.geolocation) {
      setTimeout(() => {
        setState({
          coords: DEFAULT_FALLBACK_COORDS,
          error: '이 브라우저는 위치 정보 조회를 지원하지 않습니다.',
          loading: false,
        });
      }, 0);
      return;
    }

    // 3. 위치 획득 성공 시 콜백
    const handleSuccess = (position: GeolocationPosition) => {
      setState({
        coords: {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        },
        error: null,
        loading: false,
      });
    };

    // 4. 위치 획득 실패/권한 거부 시 콜백
    const handleError = (error: GeolocationPositionError) => {
      let errorMessage = '위치 정보를 가져오는 중 에러가 발생했습니다.';
      
      switch (error.code) {
        case error.PERMISSION_DENIED:
          errorMessage = '사용자가 위치 정보 권한을 거부했습니다. (기본 위치 부산 서면으로 대체합니다)';
          break;
        case error.POSITION_UNAVAILABLE:
          errorMessage = '위치 정보 장치를 사용할 수 없습니다.';
          break;
        case error.TIMEOUT:
          errorMessage = '위치 정보를 가져오는 요청이 만료되었습니다.';
          break;
      }

      console.warn(`[Geolocation Warning] ${errorMessage}`);

      // 에러가 나더라도 기본 폴백 좌표(서면)를 세팅하여 프로그램이 강제 종료되지 않게 조치합니다.
      setState({
        coords: DEFAULT_FALLBACK_COORDS,
        error: errorMessage,
        loading: false,
      });
    };

    // 5. 위치 정보 요청 옵션 설정
    const options: PositionOptions = {
      enableHighAccuracy: true, // 높은 정확도로 설정
      timeout: 8000,            // 8초 대기 후 타임아웃
      maximumAge: 0,            // 캐싱된 위치 대신 항상 최신 데이터 조회
    };

    // 위치 조회 수행
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, options);
  }, []);

  return state;
}
