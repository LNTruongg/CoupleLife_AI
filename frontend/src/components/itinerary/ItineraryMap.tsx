import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Navigation, ExternalLink, Info, Compass } from 'lucide-react';
import { ItineraryStopItem } from '../../services/recommendationApi';
import type { RoutingResult } from '../../services/routingTypes.ts';
import type { RoutePoiDisplayItem } from './routePoiPresentation.ts';
import {
  formatRoutePoiDistance,
  getRoutePoiEndpointLabel,
  getRoutePoiMarkerLatLng,
  getRoutePolylineLatLngs,
  hasValidRoutePoiCoordinates
} from './routePoiPresentation.ts';

interface ItineraryMapProps {
  stops: ItineraryStopItem[];
  selectedStopOrder?: number | null;
  onSelectStop?: (order: number) => void;
  route?: RoutingResult;
  routePois?: RoutePoiDisplayItem[];
  selectedRoutePoiMarkerKeys?: ReadonlySet<string>;
  focusedRoutePoiMarkerKey?: string | null;
  onSelectRoutePoi?: (selectionId: string) => void;
  routeSource?: 'fallback' | 'multi-waypoint';
  googleMapsUrl?: string;
  disclaimer?: string;
  height?: string;
}

const EMPTY_ROUTE_POI_MARKER_KEYS: ReadonlySet<string> = new Set();

function createRoutePoiIcon(rank: number, selected: boolean, topRanked: boolean): L.DivIcon {
  const background = selected ? '#B83E4D' : topRanked ? '#B83E4D' : '#4D1F22';
  const outline = selected ? '3px solid #D4A359' : '2px solid #FFFDFC';
  const size = selected || topRanked ? 34 : 30;
  return L.divIcon({
    className: 'route-poi-marker',
    html: `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px;border-radius:50%;border:${outline};background:${background};color:#FFFDFC;font:700 12px system-ui;box-shadow:0 3px 10px rgba(0,0,0,.3);">${rank}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2]
  });
}

function createRouteEndpointIcon(label: 'A' | 'B', selected: boolean): L.DivIcon {
  const background = label === 'A' ? '#1E5638' : '#4D1F22';
  const outline = selected ? '3px solid #D4A359' : '2px solid #FFFDFC';
  return L.divIcon({
    className: 'route-endpoint-marker',
    html: `<span style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border: ${outline};border-radius:50%;background:${background};color:#FFFDFC;font:700 13px system-ui;box-shadow:0 3px 10px rgba(0,0,0,.3);">${label}</span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17]
  });
}

export const ItineraryMap: React.FC<ItineraryMapProps> = ({
  stops,
  selectedStopOrder,
  onSelectStop,
  route,
  routePois = [],
  selectedRoutePoiMarkerKeys = EMPTY_ROUTE_POI_MARKER_KEYS,
  focusedRoutePoiMarkerKey,
  onSelectRoutePoi,
  routeSource = 'fallback',
  googleMapsUrl,
  disclaimer,
  height = '420px',
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<{ [order: number]: L.Marker }>({});
  const polylineRef = useRef<L.Polyline | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const routeEndpointMarkersRef = useRef<{ marker: L.Marker; label: 'A' | 'B' }[]>([]);
  const routePoiMarkersRef = useRef(new Map<string, L.Marker>());
  const routePoiEndpointMarkersRef = useRef(new Map<string, L.Marker>());
  const [tileError, setTileError] = useState<boolean>(false);

  // Khởi tạo bản đồ Leaflet với Esri World Street Map và fallback OSM HOT
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Tránh re-init container
    if (!mapInstanceRef.current) {
      const map = L.map(mapContainerRef.current, {
        center: [10.7769, 106.7009], // Mặc định TP.HCM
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

      const initTileLayer = (url: string, options: L.TileLayerOptions, isFallback = false): L.TileLayer => {
        const layer = L.tileLayer(url, options);

        layer.on('tileerror', () => {
          if (!hasFallenBack && !isFallback && mapInstanceRef.current) {
            hasFallenBack = true;
            if (activeTileLayer && mapInstanceRef.current.hasLayer(activeTileLayer)) {
              mapInstanceRef.current.removeLayer(activeTileLayer);
            }
            // Fallback sang máy chủ OSM HOT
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
            // Khi cả lớp chính và fallback đều gặp lỗi kết nối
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

      // Invalidate size khi container xuất hiện từ trạng thái render ẩn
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
      const resizeObserver =
        typeof ResizeObserver !== 'undefined'
          ? new ResizeObserver((entries) => {
              if (entries[0]?.contentRect.width && entries[0].contentRect.height) {
                map.invalidateSize();
              }
            })
          : null;
      if (resizeObserver) {
        resizeObserver.observe(mapContainerRef.current);
      }

      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
        clearTimeout(timer3);
        window.removeEventListener('resize', handleResize);
        resizeObserver?.disconnect();
        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove();
          mapInstanceRef.current = null;
        }
      };
    }
  }, []);

  // Cập nhật Markers và Tuyến đường khi stops thay đổi
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Dọn dẹp markers và polyline cũ
    Object.values(markersRef.current).forEach((marker) => marker.remove());
    markersRef.current = {};
    if (polylineRef.current) {
      polylineRef.current.remove();
      polylineRef.current = null;
    }

    const validStops = stops.filter(
      (s) => s.latitude != null && s.longitude != null && !isNaN(s.latitude) && !isNaN(s.longitude)
    );

    if (validStops.length === 0) return;

    const latLngs: L.LatLngTuple[] = [];

    // Tạo custom numbered divIcon cho từng chặng
    validStops.forEach((stop) => {
      const isAnchor = stop.stop_order === 1;
      const isSelected = selectedStopOrder === stop.stop_order;
      const lat = stop.latitude!;
      const lng = stop.longitude!;
      latLngs.push([lat, lng]);

      const badgeBg = isAnchor ? '#B83E4D' : '#4D1F22';
      const borderStyle = isSelected
        ? '3px solid #B83E4D; outline: 3px solid rgba(184, 62, 77, 0.4);'
        : isAnchor
        ? '3px solid #FFFDFC;'
        : '2px solid #FFFDFC;';
      const size = isAnchor ? 34 : 30;

      const customIcon = L.divIcon({
        className: 'custom-itinerary-marker',
        html: `
          <div style="
            background-color: ${badgeBg};
            color: #FFFDFC;
            width: ${size}px;
            height: ${size}px;
            border-radius: 50%;
            border: ${borderStyle}
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: 800;
            font-family: monospace;
            font-size: ${isAnchor ? '14px' : '12px'};
            box-shadow: 0 4px 10px rgba(0,0,0,0.35);
            cursor: pointer;
            transition: transform 0.15s ease;
          ">
            ${stop.stop_order}
          </div>
        `,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([lat, lng], { icon: customIcon }).addTo(map);

      // Popup nội dung chi tiết chặng
      const popupHtml = `
        <div style="font-family: system-ui, -apple-system, sans-serif; min-width: 190px; padding: 2px;">
          <div style="font-size: 10px; font-weight: 700; color: ${isAnchor ? '#9E3C3C' : '#615C56'}; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 3px;">
            ${stop.role_title || `Chặng ${stop.stop_order}`} ${isAnchor ? '★ Quán chính' : ''}
          </div>
          <div style="font-size: 13px; font-weight: 700; color: #1F2937; margin-bottom: 3px; line-height: 1.3;">
            ${escapeHtml(stop.name)}
          </div>
          <div style="font-size: 11px; color: #4B5563; margin-bottom: 4px;">
            📍 ${escapeHtml(stop.address || stop.district)}
          </div>
          ${stop.place_category ? `<div style="font-size: 11px; color: #6B7280; margin-bottom: 4px;">🏷️ ${escapeHtml(stop.place_category)}</div>` : ''}
          <div style="font-size: 10px; color: #059669; font-weight: 600; margin-bottom: 6px;">
            ✓ Tọa độ GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})
          </div>
          ${
            stop.google_maps_place_url
              ? `<a href="${stop.google_maps_place_url}" target="_blank" rel="noopener noreferrer" style="display: inline-block; font-size: 11px; font-weight: 600; color: #9E3C3C; text-decoration: underline;">
                  Xem trên Google Maps ↗
                </a>`
              : ''
          }
        </div>
      `;

      marker.bindPopup(popupHtml);

      marker.on('click', () => {
        if (onSelectStop) {
          onSelectStop(stop.stop_order);
        }
      });

      markersRef.current[stop.stop_order] = marker;
    });

    // Vẽ đường nối giữa các chặng theo thứ tự 1 -> 2 -> 3
    if (latLngs.length >= 2) {
      polylineRef.current = L.polyline(latLngs, {
        color: '#B83E4D',
        weight: 3.5,
        dashArray: '6, 8',
        opacity: 0.85,
      }).addTo(map);
    }

    // Tự động căn khung (Fit Bounds) & invalidate size để thấy toàn bộ các điểm
    if (latLngs.length > 0) {
      map.invalidateSize();
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, {
        padding: [45, 45],
        maxZoom: 15,
      });
    }
  }, [stops, selectedStopOrder, onSelectStop]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    routePolylineRef.current?.remove();
    routePolylineRef.current = null;
    routeEndpointMarkersRef.current.forEach(({ marker }) => marker.remove());
    routeEndpointMarkersRef.current = [];
    routePoiMarkersRef.current.forEach((marker) => marker.remove());
    routePoiMarkersRef.current.clear();
    routePoiEndpointMarkersRef.current.clear();

    if (!route) return;
    const routeLatLngs = getRoutePolylineLatLngs(route);
    if (!routeLatLngs) return;
    routePolylineRef.current = L.polyline(routeLatLngs, {
      color: routeSource === 'multi-waypoint' ? '#1E5638' : '#B83E4D',
      weight: 4,
      opacity: 0.9
    }).addTo(map);

    const createEndpointMarker = (latitude: number, longitude: number, label: 'A' | 'B') => {
      const marker = L.marker([latitude, longitude], {
        icon: createRouteEndpointIcon(label, false),
        keyboard: true,
        title: label === 'A' ? 'Starting point A' : 'Destination B',
        alt: label === 'A' ? 'Starting point A' : 'Destination B'
      }).addTo(map);
      marker.bindPopup(label === 'A' ? 'Starting point (A)' : 'Destination (B)');
      routeEndpointMarkersRef.current.push({ marker, label });
      return marker;
    };

    const endpointMarkers = [
      {
        label: 'A' as const,
        position: route.origin,
        marker: createEndpointMarker(route.origin.latitude, route.origin.longitude, 'A')
      },
      {
        label: 'B' as const,
        position: route.destination,
        marker: createEndpointMarker(route.destination.latitude, route.destination.longitude, 'B')
      }
    ];

    const seenMarkerKeys = new Set<string>();
    const endpointClickMarkers = new Set<L.Marker>();
    const candidateLatLngs: L.LatLngTuple[] = [];
    routePois.forEach((item, index) => {
      const candidate = item.candidate;
      if (!hasValidRoutePoiCoordinates(candidate) || seenMarkerKeys.has(item.markerKey)) return;
      seenMarkerKeys.add(item.markerKey);
      const rank = Number.isFinite(item.rank) && item.rank > 0 ? Math.floor(item.rank) : index + 1;
      const position = getRoutePoiMarkerLatLng(candidate);
      if (!position) return;
      candidateLatLngs.push(position);
      const endpointLabel = getRoutePoiEndpointLabel(candidate, route);
      if (endpointLabel) {
        const endpoint = endpointMarkers.find((candidateEndpoint) => candidateEndpoint.label === endpointLabel);
        if (endpoint) {
          routePoiEndpointMarkersRef.current.set(item.markerKey, endpoint.marker);
          if (!endpointClickMarkers.has(endpoint.marker)) {
            endpoint.marker.on('click', () => {
              if (item.selectionId) onSelectRoutePoi?.(item.selectionId);
            });
            endpointClickMarkers.add(endpoint.marker);
          }
          return;
        }
      }

      const name = candidate.name?.trim() || 'Place name unavailable';
      const marker = L.marker(position, {
        icon: createRoutePoiIcon(rank, false, rank === 1),
        keyboard: true,
        title: `Rank ${rank}: ${name}`,
        alt: `Rank ${rank}: ${name}`
      }).addTo(map);
      const category = candidate.category?.trim();
      const distance = formatRoutePoiDistance(candidate.distance_to_route_meters);
      marker.bindPopup(`
        <div style="font-family:system-ui,-apple-system,sans-serif;min-width:150px;padding:2px;">
          <div style="font-size:10px;font-weight:700;color:#B83E4D;text-transform:uppercase;margin-bottom:3px;">Rank ${rank}</div>
          <div style="font-size:13px;font-weight:700;color:#4D1F22;margin-bottom:3px;">${escapeHtml(name)}</div>
          ${category ? `<div style="font-size:11px;color:#7A5E61;margin-bottom:3px;">${escapeHtml(category)}</div>` : ''}
          ${distance ? `<div style="font-size:11px;color:#7A5E61;">${escapeHtml(distance)}</div>` : ''}
        </div>
      `);
      marker.on('click', () => {
        if (item.selectionId) onSelectRoutePoi?.(item.selectionId);
      });
      routePoiMarkersRef.current.set(item.markerKey, marker);
    });

    map.invalidateSize();
    map.fitBounds(L.latLngBounds([...routeLatLngs, ...candidateLatLngs]), {
      padding: [40, 40],
      maxZoom: 15
    });
  }, [route, routePois, onSelectRoutePoi, routeSource]);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    routePoiMarkersRef.current.forEach((marker, markerKey) => {
      const itemIndex = routePois.findIndex((candidate) => candidate.markerKey === markerKey);
      const item = itemIndex >= 0 ? routePois[itemIndex] : undefined;
      const rank = item && Number.isFinite(item.rank) && item.rank > 0
        ? Math.floor(item.rank)
        : itemIndex + 1;
      marker.setIcon(createRoutePoiIcon(
        rank > 0 ? rank : 1,
        selectedRoutePoiMarkerKeys.has(markerKey),
        rank === 1
      ));
    });
    routeEndpointMarkersRef.current.forEach(({ marker, label }) => {
      const selected = Array.from(routePoiEndpointMarkersRef.current.entries()).some(
        ([markerKey, endpointMarker]) =>
          endpointMarker === marker && selectedRoutePoiMarkerKeys.has(markerKey)
      );
      marker.setIcon(createRouteEndpointIcon(label, selected));
    });
    const focusedMarker = focusedRoutePoiMarkerKey
      ? routePoiMarkersRef.current.get(focusedRoutePoiMarkerKey)
        ?? routePoiEndpointMarkersRef.current.get(focusedRoutePoiMarkerKey)
      : undefined;
    if (focusedMarker) {
      map.panTo(focusedMarker.getLatLng(), { animate: true, duration: 0.4 });
      focusedMarker.openPopup();
    }
  }, [selectedRoutePoiMarkerKeys, focusedRoutePoiMarkerKey, routePois]);

  // Khi selectedStopOrder thay đổi từ bên ngoài -> pan đến marker và mở popup
  useEffect(() => {
    if (!selectedStopOrder || !mapInstanceRef.current) return;
    const targetMarker = markersRef.current[selectedStopOrder];
    if (targetMarker) {
      mapInstanceRef.current.panTo(targetMarker.getLatLng(), { animate: true, duration: 0.5 });
      targetMarker.openPopup();
    }
  }, [selectedStopOrder]);

  return (
    <div className="w-full bg-white border border-[#E5D0CB] rounded-2xl overflow-hidden shadow-xs flex flex-col text-[#30282A]">
      {/* Header Bản đồ */}
      <div className="p-4 sm:p-5 bg-[#FFFCFA] border-b border-[#E5D0CB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FCE1E7] text-[#BF315B] border border-[#F4CBC6] flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5 text-[#BF315B]" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#641C2C] font-playfair tracking-tight">
              Bản đồ hành trình & các điểm dừng
            </h3>
            <p className="text-xs text-[#7A5E61] mt-0.5">
              Xem lộ trình di chuyển và vị trí các điểm dừng trên bản đồ.
            </p>
          </div>
        </div>

        {/* Nút mở Google Maps chỉ đường */}
        {googleMapsUrl && (
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-[#E26D2D] hover:bg-[#C8571E] active:scale-[0.98] text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-[0_2px_12px_rgba(226,109,45,0.25)] hover:shadow-[0_4px_16px_rgba(226,109,45,0.35)] inline-flex items-center justify-center gap-2 cursor-pointer transition-all duration-200 shrink-0"
          >
            <Navigation className="w-3.5 h-3.5 text-white" />
            <span>Đường đi Google Maps</span>
            <ExternalLink className="w-3.5 h-3.5 opacity-90" />
          </a>
        )}
      </div>

      {/* Container bản đồ Leaflet */}
      <div className="relative w-full bg-[#FFF9F7]" style={{ height }}>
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
          <div className="absolute top-2 left-2 right-2 z-10 bg-white/95 border border-[#EBDAD7] rounded-xl p-3 text-xs text-[#4D1F22] flex items-center justify-between gap-2 shadow-xs backdrop-blur-sm">
            <span className="flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[#B83E4D] shrink-0" />
              <span>Không tải được lớp bản đồ, đang hiển thị bản đồ minh hoạ.</span>
            </span>
            {googleMapsUrl && (
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-mono underline font-bold text-[#D97732] hover:text-[#BB5C22] shrink-0"
              >
                Mở Google Maps &rarr;
              </a>
            )}
          </div>
        )}

        {/* Chú giải nhanh góc bản đồ */}
        <div className="absolute bottom-3 left-3 z-10 max-w-[240px] rounded-xl border border-[#EBDAD7] bg-white/95 p-2.5 text-[11px] text-[#7A5E61] shadow-md backdrop-blur-xs pointer-events-none">
          {route ? (
            <>
              <div className="mb-1 flex items-center gap-2 font-semibold text-[#4D1F22]">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#1E5638] text-[9px] font-bold text-white">A</span>
                <span>Starting point</span>
              </div>
              <div className="mb-1 flex items-center gap-2 font-semibold text-[#4D1F22]">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#4D1F22] text-[9px] font-bold text-white">B</span>
                <span>Destination</span>
              </div>
              <div className="flex items-center gap-2 font-semibold text-[#4D1F22]">
                <span className={`h-1 w-4 rounded ${routeSource === 'multi-waypoint' ? 'bg-[#1E5638]' : 'bg-[#B83E4D]'}`} />
                <span>{routeSource === 'multi-waypoint' ? 'Route through selected stops' : 'A → B road route'}</span>
              </div>
              <div className="mt-1 flex items-center gap-2 font-semibold text-[#4D1F22]">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#B83E4D] text-[9px] font-bold text-white">1</span>
                <span>Ranked places</span>
              </div>
            </>
          ) : (
            <>
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-[#4D1F22]">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#B83E4D] text-[10px] font-bold text-white">1</span>
                <span>Quán chính</span>
              </div>
              <div className="flex items-center gap-2 font-semibold text-[#4D1F22]">
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#4D1F22] text-[10px] font-bold text-white">2</span>
                <span>Điểm kế tiếp (2, 3)</span>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Footer ngắn gọn */}
      <div className="px-4 py-2.5 bg-[#F9EEEB] border-t border-[#EBDAD7] flex items-center justify-between text-[11px] text-[#7A5E61]">
        <span>{route ? 'POI distances are measured from the route line.' : '* Đường nối minh họa'}</span>
      </div>
    </div>
  );
};

// Helper tránh XSS trong Leaflet popups
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
