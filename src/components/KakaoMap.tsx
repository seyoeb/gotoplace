/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import { useEffect, useRef, useState } from 'react';

// TypeScript에서 window 전역 객체 내 카카오 API 속성을 인식하도록 선언합니다.
declare global {
  interface Window {
    kakao: any;
  }
}

// 카카오 로컬 API에서 반환하는 문서(식당) 데이터 형태 정의
export interface KakaoPlace {
  id: string;
  place_name: string;
  category_name: string;
  phone: string;
  address_name: string;
  road_address_name: string;
  x: string; // 경도 (문자열 형식)
  y: string; // 위도 (문자열 형식)
  place_url: string;
  distance: string;
}

interface KakaoMapProps {
  latitude: number;             // 현재 검색 기준 위도 (anchorCoords.latitude)
  longitude: number;            // 현재 검색 기준 경도 (anchorCoords.longitude)
  myLatitude?: number | null;    // 실제 내 현재 물리 위치 위도 (coords.latitude)
  myLongitude?: number | null;   // 실제 내 현재 물리 위치 경도 (coords.longitude)
  places: KakaoPlace[];         // 주변 맛집 목록 데이터
  selectedPlaceId?: string | null; // 카드 등에서 선택된 특정 식당 ID
  anchorName?: string;          // 앵커 기준지 명칭 (예: "해운대", 기본값 "내 위치")
}

/**
 * 카카오 맵 지도 렌더러 컴포넌트
 * 
 * autoload=false 방식으로 카카오맵 SDK를 비동기식으로 안전하게 로드하며,
 * 내 위치 표시 및 주변 맛집 목록을 지도상의 마커와 팝업 인포윈도우로 시각화합니다.
 */
export default function KakaoMap({
  latitude,
  longitude,
  myLatitude,
  myLongitude,
  places,
  selectedPlaceId,
  anchorName,
}: KakaoMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null); // 지도가 그려질 DOM 컨테이너 참조
  const [mapInstance, setMapInstance] = useState<any>(null); // 카카오 지도 인스턴스 상태 저장
  
  // 마커 및 인포윈도우 객체들을 누적 관리하고, 갱신 시 소거하기 위한 ref
  const markersRef = useRef<any[]>([]);
  const infoWindowRef = useRef<any>(null);
  const myLocationMarkerRef = useRef<any>(null);
  const anchorMarkerRef = useRef<any>(null);

  // 1단계: 카카오 맵 SDK 스크립트 비동기 동적 로드
  useEffect(() => {
    const kakaoAppKey = process.env.NEXT_PUBLIC_KAKAO_JS_KEY;
    if (!kakaoAppKey) {
      console.error('[KakaoMap Error] NEXT_PUBLIC_KAKAO_JS_KEY 환경변수가 설정되어 있지 않습니다.');
      return;
    }

    const scriptId = 'kakao-map-sdk';
    let script = document.getElementById(scriptId) as HTMLScriptElement;

    // 카카오 SDK 로드 완료 후 지도를 생성하는 핵심 내부 함수
    const initializeMap = () => {
      if (!mapContainerRef.current) return;
      
      // autoload=false 환경에서는 window.kakao.maps.load() 콜백 함수 안에서 지도를 초기화해야 합니다.
      window.kakao.maps.load(() => {
        const container = mapContainerRef.current;
        const centerLatLng = new window.kakao.maps.LatLng(latitude, longitude);
        
        const mapOptions = {
          center: centerLatLng, // 지도 초기 중심 좌표
          level: 4,            // 지도 줌 레벨 (1~14, 숫자가 작을수록 확대)
        };

        const map = new window.kakao.maps.Map(container, mapOptions);
        
        // 줌 컨트롤러 UI 추가
        const zoomControl = new window.kakao.maps.ZoomControl();
        map.addControl(zoomControl, window.kakao.maps.ControlPosition.RIGHT);

        setMapInstance(map);
      });
    };

    if (!script) {
      // 스크립트 태그가 문서에 없으면 동적으로 생성하여 부착
      script = document.createElement('script');
      script.id = scriptId;
      script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${kakaoAppKey}&autoload=false`;
      script.async = true;
      script.onload = () => {
        initializeMap();
      };
      document.head.appendChild(script);
    } else {
      // 이미 스크립트가 부착되어 있는 경우 즉시 초기화 시도
      if (window.kakao && window.kakao.maps) {
        initializeMap();
      }
    }
  }, [latitude, longitude]);

  // 2단계: 내 실제 위치 및 검색 앵커 위치 마커 그리기
  useEffect(() => {
    if (!mapInstance) return;

    // 기존 내 위치 및 앵커 마커가 있다면 제거
    if (myLocationMarkerRef.current) {
      myLocationMarkerRef.current.setMap(null);
    }
    if (anchorMarkerRef.current) {
      anchorMarkerRef.current.setMap(null);
    }

    const centerLatLng = new window.kakao.maps.LatLng(latitude, longitude);
    
    // 앵커가 내 물리 위치와 오차 범위(0.0001) 이상 다른지 판정
    const isAnchored = 
      myLatitude && 
      myLongitude && 
      (Math.abs(latitude - myLatitude) > 0.0001 || Math.abs(longitude - myLongitude) > 0.0001);

    if (isAnchored && myLatitude && myLongitude) {
      // 1. 내 물리적 위치 마커 그리기 (기본 마커)
      const myLatLng = new window.kakao.maps.LatLng(myLatitude, myLongitude);
      const myMarker = new window.kakao.maps.Marker({
        position: myLatLng,
        map: mapInstance,
      });
      myLocationMarkerRef.current = myMarker;

      const myLocationInfo = new window.kakao.maps.InfoWindow({
        content: '<div style="padding:5px;font-size:12px;font-weight:bold;color:#2563eb;text-align:center;">내 현재 위치</div>',
      });
      myLocationInfo.open(mapInstance, myMarker);
      setTimeout(() => myLocationInfo.close(), 3000);

      // 2. 검색 앵커 위치 마커 그리기 (노란색 별 마커)
      const imageSrc = 'https://t1.daumcdn.net/localimg/localimages/07/mapapidoc/markerStar.png';
      const imageSize = new window.kakao.maps.Size(24, 35);
      const markerImage = new window.kakao.maps.MarkerImage(imageSrc, imageSize);

      const anchorMarker = new window.kakao.maps.Marker({
        position: centerLatLng,
        map: mapInstance,
        image: markerImage,
      });
      anchorMarkerRef.current = anchorMarker;

      const displayAnchorName = anchorName || '선택한 장소';
      const anchorInfo = new window.kakao.maps.InfoWindow({
        content: `<div style="padding:5px;font-size:12px;font-weight:bold;color:#dc2626;text-align:center;">📍 ${displayAnchorName}</div>`,
      });
      anchorInfo.open(mapInstance, anchorMarker);
      setTimeout(() => anchorInfo.close(), 3000);
    } else {
      // 앵커가 내 물리 위치와 같음 -> 단일 마커 그리기
      const marker = new window.kakao.maps.Marker({
        position: centerLatLng,
        map: mapInstance,
      });
      myLocationMarkerRef.current = marker;

      const myLocationInfo = new window.kakao.maps.InfoWindow({
        content: '<div style="padding:5px;font-size:12px;font-weight:bold;color:#2563eb;text-align:center;">내 현재 위치</div>',
      });
      myLocationInfo.open(mapInstance, marker);
      setTimeout(() => myLocationInfo.close(), 3000);
    }

    // 지도 중심 부드럽게 이동
    mapInstance.panTo(centerLatLng);

  }, [mapInstance, latitude, longitude, myLatitude, myLongitude, anchorName]);

  // 3단계: 주변 맛집(places) 목록을 마커로 시각화 및 클린업
  useEffect(() => {
    if (!mapInstance) return;

    // [Clean-up] 기존에 존재하던 주변 맛집 마커들을 지도에서 완전히 소거합니다.
    markersRef.current.forEach((marker) => marker.setMap(null));
    markersRef.current = [];

    // 열려있는 인포윈도우가 있다면 닫음
    if (infoWindowRef.current) {
      infoWindowRef.current.close();
    }

    // 새로운 인포윈도우 인스턴스 싱글톤 관리
    const infoWindow = new window.kakao.maps.InfoWindow({
      removable: true, // 닫기 버튼(X) 노출 설정
    });
    infoWindowRef.current = infoWindow;

    // 맛집 목록을 순회하며 마커를 추가합니다.
    const newMarkers = places.map((place) => {
      const placePosition = new window.kakao.maps.LatLng(
        parseFloat(place.y),
        parseFloat(place.x)
      );

      // 카카오 기본 마커 생성
      const marker = new window.kakao.maps.Marker({
        position: placePosition,
        map: mapInstance,
      });

      // 마커를 클릭했을 때 말풍선(인포윈도우)을 열어주는 이벤트 바인딩
      window.kakao.maps.event.addListener(marker, 'click', () => {
        const categoryName = place.category_name.split(' > ').pop() || '음식점';
        
        // 인포윈도우 안에 그려질 심플하고 깔끔한 한국어 HTML 마크업
        const contentHtml = `
          <div style="padding:10px; min-width:200px; font-family:sans-serif; line-height:1.4;">
            <span style="font-size:11px; color:#888; font-weight:normal;">${categoryName}</span>
            <h4 style="margin:2px 0 6px 0; font-size:14px; font-weight:bold; color:#1e293b;">${place.place_name}</h4>
            <p style="margin:0 0 8px 0; font-size:11px; color:#475569;">${place.road_address_name || place.address_name}</p>
            
            <div style="margin:6px 0; padding-top:6px; border-top:1px solid #f1f5f9;">
              <a href="https://app.catchtable.co.kr" target="_blank" rel="noopener noreferrer" onclick="window.handleCatchtableClick(event, decodeURIComponent('${encodeURIComponent(place.place_name)}'))" style="font-size:11px; font-weight:bold; color:#475569; text-decoration:none; display:inline-block; margin-bottom:2px;">
                캐치테이블에서 찾기 ↗
              </a>
              <span style="font-size:9px; color:#94a3b8; display:block;">
                가게 이름이 복사돼요
              </span>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid #f1f5f9; padding-top:6px; margin-top:6px;">
              <span style="font-size:11px; font-weight:bold; color:#2563eb;">거리: ${place.distance}m</span>
              <a href="${place.place_url}" target="_blank" rel="noopener noreferrer" style="font-size:11px; font-weight:bold; color:#ffffff; background-color:#2563eb; padding:3px 8px; border-radius:4px; text-decoration:none;">길찾기</a>
            </div>
          </div>
        `;

        infoWindow.setContent(contentHtml);
        infoWindow.open(mapInstance, marker);
        
        // 클릭 시 해당 마커 위치로 부드럽게 지도 중심 이동
        mapInstance.panTo(placePosition);
      });

      return marker;
    });

    // 현재 생성된 마커들을 관리 ref 배열에 보관
    markersRef.current = newMarkers;

    // 요구사항: 마커가 변경/추가될 때 모든 마커가 화면 안에 들어오도록 지도의 바운더리를 조절합니다.
    if (newMarkers.length > 0) {
      const bounds = new window.kakao.maps.LatLngBounds();
      places.forEach((place) => {
        bounds.extend(new window.kakao.maps.LatLng(parseFloat(place.y), parseFloat(place.x)));
      });
      mapInstance.setBounds(bounds);
    }
  }, [mapInstance, places]);

  // 4단계: 외부 리스트 카드를 클릭하여 selectedPlaceId가 변경될 때 지도를 포커싱하고 팝업을 띄우는 편의 기능
  useEffect(() => {
    if (!mapInstance || !selectedPlaceId || places.length === 0) return;

    // 해당 ID를 가진 맛집 검색
    const targetIndex = places.findIndex(p => p.id === selectedPlaceId);
    if (targetIndex === -1) return;

    const targetPlace = places[targetIndex];
    const targetMarker = markersRef.current[targetIndex];
    
    if (targetMarker && targetPlace) {
      // 카카오 맵 클릭 이벤트를 강제로 발생시켜 인포윈도우를 엽니다.
      window.kakao.maps.event.trigger(targetMarker, 'click');
    }
  }, [mapInstance, selectedPlaceId, places]);

  return (
    <div className="relative w-full h-[40vh] md:h-[50vh] rounded-2xl overflow-hidden border border-slate-200/80 shadow-md">
      {/* 지도가 그려질 타겟 엘리먼트 (높이를 상위 vh 비율에 100% 맞춤) */}
      <div id="map" ref={mapContainerRef} className="w-full h-full" />
      
      {!mapInstance && (
        <div className="absolute inset-0 bg-slate-50 flex flex-col justify-center align-center items-center gap-3">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600"></div>
          <span className="text-sm font-semibold text-slate-500">카카오 지도를 로드하는 중입니다...</span>
        </div>
      )}
    </div>
  );
}
