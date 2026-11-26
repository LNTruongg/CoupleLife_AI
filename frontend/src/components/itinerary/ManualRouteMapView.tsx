import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Navigation, ArrowLeft, ExternalLink, Compass, MapPin, Bookmark, Check, Loader2, X } from 'lucide-react';
import { Restaurant } from '../../types';
import { useAuth } from '../../contexts/AuthContext';
import { createSavedItinerary, CreateSavedItineraryPayload } from '../../services/itineraryApi';
import { ItineraryData } from '../../services/recommendationApi';
import { buildGoogleMapsRouteUrl } from '../../services/googleMapsUrl';

interface ManualRouteMapViewProps {
  venues: Restaurant[];
  onBackToSelection: () => void;
  onNavigateAuth?: () => void;
}

export const ManualRouteMapView: React.FC<ManualRouteMapViewProps> = ({
  venues,
  onBackToSelection,
  onNavigateAuth,
}) => {
  const { isAuthenticated } = useAuth();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<{ [order: number]: L.Marker }>({});
  const polylineRef = useRef<L.Polyline | null>(null);
  const [activeStopOrder, setActiveStopOrder] = useState<number>(1);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isSaved, setIsSaved] = useState<boolean>(false);
  const isSavingRef = useRef<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const googleMapsUrl = buildGoogleMapsRouteUrl(venues);

  const [tileError, setTileError] = useState<boolean>(false);

  // Khởi tạo bản đồ Leaflet với tile endpoint hợp lệ (Esri World Street Map + OSM HOT fallback)
  useEffect(() => {
    if (!mapContainerRef.current) return;

    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [10.7769, 106.7009],
        zoom: 13,
        zoomControl: true,
        attributionControl: true,
      });

      // Bỏ tiền tố "Leaflet | " mặc định theo yêu cầu
      if (map.attributionControl) {
        map.attributionControl.setPrefix(false);
      }

      let activeTileLayer: L.TileLayer | null = null;
      let hasFallenBack = false;

      // Hàm khởi tạo tile layer với cơ chế tự động chuyển fallback nếu gặp lỗi mạng
      const initTileLayer = (url: string, options: L.TileLayerOptions, isFallback = false): L.TileLayer => {
        const layer = L.tileLayer(url, options);

        layer.on('tileerror', () => {
          if (!hasFallenBack && !isFallback && mapInstanceRef.current) {
            hasFallenBack = true;
            if (activeTileLayer && mapInstanceRef.current.hasLayer(activeTileLayer)) {
              mapInstanceRef.current.removeLayer(activeTileLayer);
            }
            // Fallback sang máy chủ OSM HOT nếu Esri gặp sự cố mạng
            const fallbackLayer = initTileLayer(
              'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
              {
                attribution:
                  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors, Tiles &copy; <a href="https://www.hotosm.org/" target="_blank" rel="noopener noreferrer">HOT</a>',
                maxZoom: 19,
                subdomains: ['a', 'b', 'c'],
              },
              true
            );
            activeTileLayer = fallbackLayer;
            fallbackLayer.addTo(mapInstanceRef.current);
          } else if (isFallback) {
            // Khi cả nguồn tile chính và nguồn tile phụ đều lỗi -> chuyển sang chế độ bản đồ minh họa
            setTileError(true);
          }
        });

        return layer;
      };

      // Nguồn tile chính: Esri World Street Map (Không yêu cầu API key, không watermark, đầy đủ tên đường tiếng Việt)
      const primaryLayer = initTileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        {
          attribution:
            'Tiles &copy; <a href="https://www.esri.com" target="_blank" rel="noopener noreferrer">Esri</a> &mdash; &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
          maxZoom: 19,
        }
      );
      activeTileLayer = primaryLayer;
      primaryLayer.addTo(map);

      mapInstanceRef.current = map;

      // Xử lý invalidateSize() để map tính toán kích thước container chính xác khi xuất hiện từ trạng thái ẩn
      const timer1 = setTimeout(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 100);

      const timer2 = setTimeout(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 300);

      const timer3 = setTimeout(() => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      }, 600);

      const handleResize = () => {
        if (mapInstanceRef.current) {
          mapInstanceRef.current.invalidateSize();
        }
      };
      window.addEventListener('resize', handleResize);

      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
        clearTimeout(timer3);
        window.removeEventListener('resize', handleResize);
        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove();
          mapInstanceRef.current = null;
        }
      };
    }
  }, []);

  // Cập nhật Markers và Tuyến đường khi venues thay đổi
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Dọn dẹp markers và polyline cũ
    Object.values(markersRef.current).forEach((m) => m.remove());
    markersRef.current = {};
    if (polylineRef.current) {
      polylineRef.current.remove();
      polylineRef.current = null;
    }

    const validVenues = venues.filter(
      (v) => v.latitude != null && v.longitude != null && !isNaN(v.latitude) && !isNaN(v.longitude)
    );

    if (validVenues.length === 0) return;

    const latLngs: L.LatLngTuple[] = [];

    validVenues.forEach((venue, idx) => {
      const order = idx + 1;
      const lat = venue.latitude!;
      const lng = venue.longitude!;
      latLngs.push([lat, lng]);

      const isAnchor = order === 1;
      const isSelected = activeStopOrder === order;
      const badgeBg = isAnchor ? '#B83E4D' : '#4D1F22';
      const border = isSelected
        ? '3px solid #B83E4D; outline: 3px solid rgba(184, 62, 77, 0.4);'
        : '2px solid #FFFFFF;';

      const customIcon = L.divIcon({
        className: 'custom-venue-marker',
        html: `
          <div style="
            background-color: ${badgeBg};
            color: #FFFFFF;
            width: 34px;
            height: 34px;
            border-radius: 50%;
            border: ${border}
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 800;
            font-family: monospace;
            font-size: 14px;
            box-shadow: 0 4px 14px rgba(77, 31, 34, 0.25);
            cursor: pointer;
            transition: transform 0.15s ease;
          ">
            ${order}
          </div>
        `,
        iconSize: [34, 34],
        iconAnchor: [17, 17],
      });

      const marker = L.marker([lat, lng], { icon: customIcon }).addTo(map);

      const popupHtml = `
        <div style="font-family: system-ui, sans-serif; min-width: 180px; padding: 2px;">
          <div style="font-size: 10px; font-weight: 700; color: #B83E4D; text-transform: uppercase; margin-bottom: 2px;">
            Chặng ${order} ${isAnchor ? '★ Điểm đầu tiên' : ''}
          </div>
          <div style="font-size: 13px; font-weight: 700; color: #4D1F22; margin-bottom: 3px;">
            ${escapeHtml(venue.name)}
          </div>
          <div style="font-size: 11px; color: #7A5E61; margin-bottom: 4px;">
            📍 ${escapeHtml(venue.address || venue.district)}
          </div>
          ${
            venue.community_stars != null
              ? `<div style="font-size: 11px; color: #D97706; font-weight: 600; margin-bottom: 3px;">★ ${venue.community_stars.toFixed(1)}/5 (${venue.review_count || 0} đánh giá)</div>`
              : `<div style="font-size: 10px; color: #7A5E61; font-style: italic; margin-bottom: 3px;">Chưa có đánh giá</div>`
          }
          <div style="font-size: 10px; color: #B83E4D; font-weight: 600;">
            ✓ Tọa độ GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})
          </div>
        </div>
      `;
      marker.bindPopup(popupHtml);

      marker.on('click', () => {
        setActiveStopOrder(order);
      });

      markersRef.current[order] = marker;
    });

    // Vẽ đường nét đứt trực quan biểu diễn hành trình
    if (latLngs.length >= 2) {
      polylineRef.current = L.polyline(latLngs, {
        color: '#B83E4D',
        weight: 3.5,
        dashArray: '6, 8',
        opacity: 0.85,
      }).addTo(map);
    }

    // Auto fit bounds & invalidate size
    if (latLngs.length > 0) {
      map.invalidateSize();
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 16 });
    }
  }, [venues, activeStopOrder]);

  const handleSelectStop = (order: number) => {
    setActiveStopOrder(order);
    const target = markersRef.current[order];
    if (target && mapInstanceRef.current) {
      mapInstanceRef.current.panTo(target.getLatLng(), { animate: true, duration: 0.5 });
      target.openPopup();
    }
  };

  const calculateHaversineDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 10) / 10;
  };

  const handleSaveItinerary = async () => {
    if (isSavingRef.current || isSaving || isSaved) return;

    if (!isAuthenticated) {
      setToastMessage('Vui lòng đăng nhập để lưu lịch trình vào tài khoản.');
      setTimeout(() => {
        if (onNavigateAuth) {
          onNavigateAuth();
        } else {
          window.location.hash = 'auth';
        }
      }, 1200);
      return;
    }

    if (!venues || venues.length === 0) {
      setErrorMessage('Không có điểm hẹn nào trong lịch trình để lưu.');
      return;
    }

    isSavingRef.current = true;
    setIsSaving(true);
    setErrorMessage(null);

    try {
      const totalCostMin = venues.reduce((acc, v) => acc + (v.price_min || 0), 0);
      const totalCostMax = venues.reduce((acc, v) => acc + (v.price_max || v.price_min || 0), 0);

      let totalDistance = 0;
      if (venues.length > 1) {
        for (let i = 0; i < venues.length - 1; i++) {
          const v1 = venues[i];
          const v2 = venues[i + 1];
          if (v1.latitude != null && v1.longitude != null && v2.latitude != null && v2.longitude != null) {
            totalDistance += calculateHaversineDistance(v1.latitude, v1.longitude, v2.latitude, v2.longitude);
          }
        }
      }
      totalDistance = Math.round(totalDistance * 10) / 10;

      const title =
        venues.length === 1
          ? `Lịch trình 1 điểm hẹn — ${venues[0].name}`
          : venues.length === 2
          ? `Lịch trình 2 chặng — ${venues[0].name} & ${venues[1].name}`
          : `Lịch trình ${venues.length} chặng — ${venues[0].name} & ${venues[venues.length - 1].name}`;

      const dateStr = new Date().toLocaleDateString('vi-VN');

      const itineraryData: ItineraryData = {
        itinerary_id: `manual_${Date.now()}`,
        date: dateStr,
        start_time: '18:00',
        total_stops: venues.length,
        requested_stops: venues.length,
        stops: venues.map((v, idx) => {
          const order = idx + 1;
          const roleTitle = order === 1 ? 'Điểm hẹn 1' : order === 2 ? 'Điểm hẹn 2' : `Điểm hẹn ${order}`;
          const startTime = order === 1 ? '18:00' : order === 2 ? '19:45' : '21:15';
          const endTime = order === 1 ? '19:30' : order === 2 ? '21:00' : '22:30';
          const prevVenue = idx > 0 ? venues[idx - 1] : null;
          const stopDist =
            prevVenue && prevVenue.latitude != null && prevVenue.longitude != null && v.latitude != null && v.longitude != null
              ? calculateHaversineDistance(prevVenue.latitude, prevVenue.longitude, v.latitude, v.longitude)
              : null;

          return {
            stop_order: order,
            stop_role: order === 1 ? 'anchor' : 'supplementary',
            role_title: roleTitle,
            stop_type: v.category || 'Ẩm thực',
            is_fixed: order === 1,
            restaurant_id: v.id,
            name: v.name,
            district: v.district || '',
            address: v.address || v.district || '',
            latitude: v.latitude ?? null,
            longitude: v.longitude ?? null,
            place_category: v.category || null,
            category: v.category || null,
            community_stars: v.community_stars ?? null,
            review_count: v.review_count || 0,
            price_min: v.price_min ?? null,
            price_max: v.price_max ?? null,
            price_unit: 'VND',
            cost_couple_min: v.price_min ?? null,
            cost_couple_max: v.price_max ?? null,
            cost_couple_estimated: v.price_min && v.price_max ? Math.round((v.price_min + v.price_max) / 2) : null,
            estimated_cost_per_person: v.price_min ? Math.round(v.price_min / 2) : null,
            estimated_cost_couple: v.price_min ?? null,
            is_price_available: Boolean(v.price_min || v.price_max),
            is_cost_certain: true,
            scheduled_start_time: startTime,
            scheduled_end_time: endTime,
            opening_hours_reference: v.opening_hours || null,
            opening_hours: v.opening_hours || null,
            hours_compatibility: 'match',
            is_hours_verified: true,
            hours_notes: 'Giờ mở cửa phù hợp',
            opening_hours_note: 'Khung giờ gợi ý buổi tối',
            travel_buffer_minutes: 15,
            haversine_distance_from_previous_km: stopDist,
            google_maps_place_url:
              (v as any).google_maps_url ||
              `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.name}, TP. Hồ Chí Minh`)}`,
          };
        }),
        total_cost_couple_min: totalCostMin > 0 ? totalCostMin : null,
        total_cost_couple_max: totalCostMax > 0 ? totalCostMax : null,
        total_cost_couple_estimated:
          totalCostMin > 0 || totalCostMax > 0 ? Math.round((totalCostMin + totalCostMax) / 2) : null,
        cost_status: 'custom_selection',
        cost_notes: 'Lịch trình tùy chọn từ bản đồ',
        total_haversine_distance_km: totalDistance,
        distance_notes: `${venues.length} điểm hẹn`,
        travel_buffer_note: '15-20 phút di chuyển giữa các chặng',
        google_maps_full_route_url: googleMapsUrl,
        google_maps_disclaimer: 'Đường đi ước tính trên Google Maps',
        status: 'success',
        message: 'Lịch trình tùy chọn từ bản đồ',
        couple_personalization_notes: 'Lịch trình hẹn hò tùy chọn cá nhân',
      };

      const payload: CreateSavedItineraryPayload = {
        title,
        trip_date: dateStr,
        start_time: '18:00',
        total_stops: venues.length,
        total_cost_min: totalCostMin > 0 ? totalCostMin : undefined,
        total_cost_max: totalCostMax > 0 ? totalCostMax : undefined,
        total_distance_km: totalDistance,
        itinerary_data: itineraryData,
      };

      await createSavedItinerary(payload);
      setIsSaved(true);
      isSavingRef.current = true;
      setToastMessage('Đã lưu lịch trình thành công vào Hồ sơ cá nhân!');
    } catch (err: any) {
      isSavingRef.current = false;
      setErrorMessage(err.message || 'Không thể lưu lịch trình. Vui lòng thử lại.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-white border border-[#EBDAD7] rounded-[20px] overflow-hidden shadow-[0_8px_30px_rgba(77,31,34,0.06)] text-[#30282A]">
      {/* Top Bar Điều Hướng */}
      <div className="p-4 sm:p-5 bg-[#FFF9F7] border-b border-[#EBDAD7] flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToSelection}
            className="px-3.5 py-2 rounded-xl border border-[#EBDAD7] bg-white hover:border-[#B83E4D] text-[#7A5E61] hover:text-[#4D1F22] text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Đổi Lựa Chọn</span>
          </button>

          <div>
            <span className="font-mono text-[10px] text-[#B83E4D] uppercase tracking-wider block font-bold">
              BẢN ĐỒ LỘ TRÌNH ĐÃ CHỌN
            </span>
            <h2 className="font-playfair text-lg sm:text-xl font-bold text-[#4D1F22]">
              Hành Trình {venues.length} Điểm Hẹn
            </h2>
          </div>
        </div>

        {/* Action Buttons: Lưu Lịch Trình + Đường Đi Google Maps */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleSaveItinerary}
            disabled={isSaving || isSaved}
            className={`text-xs font-bold uppercase tracking-wider px-4 sm:px-5 py-2.5 rounded-xl inline-flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer shadow-sm ${
              isSaved
                ? 'bg-[#1E5638] text-white cursor-default'
                : 'bg-[#B83E4D] hover:bg-[#982E3D] active:scale-[0.98] text-white shadow-[0_2px_12px_rgba(184,62,77,0.3)] hover:shadow-[0_4px_16px_rgba(184,62,77,0.4)] disabled:opacity-70 disabled:cursor-not-allowed'
            }`}
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Đang Lưu...</span>
              </>
            ) : isSaved ? (
              <>
                <Check className="w-4 h-4 text-white" />
                <span>Đã Lưu Lịch Trình</span>
              </>
            ) : (
              <>
                <Bookmark className="w-4 h-4 text-white" />
                <span>Lưu Lịch Trình</span>
              </>
            )}
          </button>

          {/* Nút Đường Đi Google Maps */}
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-[#D97732] hover:bg-[#BB5C22] active:scale-[0.98] text-white text-xs font-bold uppercase tracking-wider px-4 sm:px-5 py-2.5 rounded-xl shadow-[0_2px_12px_rgba(217,119,50,0.3)] hover:shadow-[0_4px_16px_rgba(217,119,50,0.4)] inline-flex items-center justify-center gap-2 cursor-pointer transition-all duration-200"
          >
            <Navigation className="w-4 h-4 text-white" />
            <span>
              {venues.length === 1
                ? 'ĐƯỜNG ĐI (1 ĐIỂM)'
                : `ĐƯỜNG ĐI (${venues.length} ĐIỂM)`}
            </span>
            <ExternalLink className="w-3.5 h-3.5 opacity-90" />
          </a>
        </div>
      </div>

      {/* Notifications */}
      {toastMessage && (
        <div className="mx-4 sm:mx-5 my-2.5 p-3.5 bg-[#F2F8F5] border border-[#CDE5D8] text-[#1E5638] rounded-xl text-xs flex items-center justify-between shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>{toastMessage}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-[#1E5638] hover:text-black cursor-pointer p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div className="mx-4 sm:mx-5 my-2.5 p-3.5 bg-[#FDEEED] border border-[#F4CBC6] text-[#B83E4D] rounded-xl text-xs flex items-center justify-between shadow-xs animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#B83E4D]" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-[#B83E4D] hover:text-black cursor-pointer p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Split View Layout: Desktop 65% / 35%, Mobile 100% dọc */}
      <div className="grid grid-cols-1 lg:grid-cols-[65%_35%] min-h-[480px]">
        {/* Bản đồ Leaflet OSM */}
        <div className="relative w-full h-[340px] sm:h-[420px] lg:h-[540px] bg-[#FFF9F7]">
          <div
            ref={mapContainerRef}
            className="w-full h-full z-0"
            style={{
              backgroundColor: '#FFF9F7',
              backgroundImage: 'radial-gradient(circle, #EBDAD7 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          />

          {tileError && (
            <div className="absolute top-3 left-3 right-3 z-10 bg-white/95 border border-[#EBDAD7] rounded-xl p-3 text-xs text-[#4D1F22] flex items-center justify-between gap-2 shadow-lg backdrop-blur-sm">
              <span className="flex items-center gap-1.5">
                <Compass className="w-3.5 h-3.5 text-[#B83E4D] shrink-0" />
                <span>Không tải được lớp bản đồ, đang hiển thị bản đồ minh hoạ.</span>
              </span>
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-mono underline font-bold text-[#D97732] hover:text-[#BB5C22] shrink-0"
              >
                Mở Google Maps &rarr;
              </a>
            </div>
          )}

          {/* Chú giải góc bản đồ */}
          <div className="absolute bottom-3 left-3 z-10 bg-white/95 backdrop-blur-xs border border-[#EBDAD7] rounded-xl p-3 text-[11px] text-[#7A5E61] shadow-md max-w-[240px] pointer-events-none">
            <div className="flex items-center gap-2 mb-1.5 text-[#4D1F22] font-semibold">
              <span className="w-4 h-4 rounded-full bg-[#B83E4D] text-white flex items-center justify-center text-[10px] font-bold">1</span>
              <span>Điểm đầu tiên</span>
            </div>
            {venues.length > 1 && (
              <div className="flex items-center gap-2 text-[#4D1F22] font-semibold">
                <span className="w-4 h-4 rounded-full bg-[#4D1F22] text-white flex items-center justify-center text-[10px] font-bold">2</span>
                <span>Điểm tiếp theo (2, 3)</span>
              </div>
            )}
          </div>
        </div>

        {/* Panel Danh Sách Chặng Bên Cạnh */}
        <div className="p-5 sm:p-6 bg-[#FFF9F7] border-t lg:border-t-0 lg:border-l border-[#EBDAD7] flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#EBDAD7]">
              <span className="font-mono text-xs uppercase tracking-wider text-[#7A5E61]">
                Thứ tự di chuyển
              </span>
              <span className="font-mono text-xs text-[#B83E4D] font-bold">
                {venues.length} điểm hẹn
              </span>
            </div>

            <div className="space-y-3">
              {venues.map((venue, idx) => {
                const order = idx + 1;
                const isActive = activeStopOrder === order;
                return (
                  <div
                    key={venue.id}
                    onClick={() => handleSelectStop(order)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                      isActive
                        ? 'bg-[#FDEEED] border-[#B83E4D] shadow-xs ring-2 ring-[#B83E4D]/20'
                        : 'bg-white border-[#EBDAD7] hover:border-[#D9C4C0]'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0 mt-0.5 ${
                        order === 1 ? 'bg-[#B83E4D] text-white' : 'bg-[#4D1F22] text-white'
                      }`}
                    >
                      {order}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <h4 className="font-playfair text-sm font-bold text-[#4D1F22] truncate">
                          {venue.name}
                        </h4>
                        {isActive && (
                          <span className="text-[10px] font-mono text-[#B83E4D] bg-[#FDEEED] px-1.5 py-0.5 rounded font-bold shrink-0">
                            Đang xem
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[#7A5E61] truncate mt-0.5">
                        {venue.address ? `${venue.address}, ` : ''}{venue.district}
                      </p>

                      <div className="flex items-center gap-3 mt-2 text-[11px] text-[#7A5E61]">
                        <span>{venue.category || 'Ẩm thực'}</span>
                        {venue.community_stars != null ? (
                          <span className="text-[#30282A] font-medium">
                            <span className="text-[#D4A359]">★</span> {venue.community_stars.toFixed(1)}/5
                          </span>
                        ) : (
                          <span className="italic">Chưa có đánh giá</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chú thích ngắn gọn */}
          <div className="pt-3 mt-3 border-t border-[#EBDAD7] text-[11px] text-[#7A5E61]">
            <span>* Đường nối minh họa (khoảng cách ước tính theo đường chim bay; mở Google Maps để dẫn đường thực tế)</span>
          </div>
        </div>
      </div>
    </div>
  );
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
