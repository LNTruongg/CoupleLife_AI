import type { Restaurant } from '../types/index.ts';

export interface PersonWeightsInput {
  couple_score?: number;
  price_fit?: number;
  distance_km?: number;
  semantic_match?: number;
  personality_fit?: number;
}

export interface PersonInput {
  name: string;
  district?: string;
  latitude?: number;
  longitude?: number;
  budget_max?: number;
  weights?: PersonWeightsInput;
}

export interface RecommendationRequest {
  query: string;
  person_a: PersonInput;
  person_b: PersonInput;
  limit?: number;
  use_llm?: boolean;
  sandbox_v1?: boolean;
}

export interface RecommendationApiItem {
  rank: number;
  restaurant_id: string;
  name: string;
  district: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  price_min: number | null;
  price_max: number | null;
  community_stars: number | null;
  review_count: number;
  opening_hours: string | null;
  category: string | null;
  group_score: number;
  food_score: number | null;
  date_score: number | null;
  tradeoff_label: string | null;
  explanation: string;
  highlight_aspects: string[];
  tier?: 'tier_1_ranked' | 'tier_2_discovery';
  data_status?: string;
  source_license?: string;
  price_status?: string | null;
  rating_status?: string | null;
  image_url?: string | null;
  image_attribution?: string | null;
  geo_dist_km?: {
    a?: number;
    b?: number;
    distance_a_km?: number;
    distance_b_km?: number;
    max_distance_km?: number;
    distance_imbalance_km?: number;
  };
}

export interface RecommendationApiResponse {
  status: string;
  message: string;
  data: {
    query_summary: {
      parsed_districts: string[];
      shared_budget: number | null;
      fairness_score: number;
      semantic_query: string;
    };
    items: RecommendationApiItem[];
    debug_log?: Record<string, unknown>;
  };
}

// Bảng tọa độ trung tâm các quận chính tại TP.HCM
export const DISTRICT_COORDINATES: Record<string, { lat: number; lng: number }> = {
  'Quận 1': { lat: 10.7769, lng: 106.7009 },
  'Quận 3': { lat: 10.7828, lng: 106.6874 },
  'Bình Thạnh': { lat: 10.8030, lng: 106.7118 },
  'Thảo Điền': { lat: 10.8041, lng: 106.7345 },
  'TP. Thủ Đức': { lat: 10.8494, lng: 106.7537 },
  'Phú Nhuận': { lat: 10.7963, lng: 106.6874 },
  'Quận 10': { lat: 10.7716, lng: 106.6664 },
  'Quận 7': { lat: 10.7328, lng: 106.7183 },
  'Quận 2': { lat: 10.7872, lng: 106.7498 },
  'Gò Vấp': { lat: 10.8388, lng: 106.6658 },
  'Tân Bình': { lat: 10.8015, lng: 106.6557 },
  'Quận 5': { lat: 10.7554, lng: 106.6664 }
};

const normalizeCoordinate = (
  value: number | null | undefined,
  minimum: number,
  maximum: number
): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= minimum && value <= maximum
    ? value
    : null;

/**
 * Chuyển đổi dữ liệu API Item từ Spring Boot thành đối tượng Restaurant chuẩn của Frontend
 */
export function mapApiItemToRestaurant(
  item: RecommendationApiItem,
  personAName: string = 'Bạn A',
  personBName: string = 'Bạn B'
): Restaurant {
  const isTier2 = item.tier === 'tier_2_discovery';
  const priceMin = item.price_min ?? 0;
  const priceMax = item.price_max ?? priceMin;
  const priceText =
    isTier2 || item.price_min == null
      ? item.price_status || 'Chưa có thông tin giá'
      : priceMin > 0
        ? priceMax > priceMin
          ? `${priceMin.toLocaleString('vi-VN')} đ - ${priceMax.toLocaleString('vi-VN')} đ`
          : `${priceMin.toLocaleString('vi-VN')} đ/người`
        : 'Chưa có thông tin giá';

  return {
    id: item.restaurant_id,
    name: item.name,
    category: item.category || 'Ẩm thực hẹn hò',
    district: item.district,
    address: item.address,
    price_min: priceMin,
    price_max: priceMax,
    price_text: priceText,
    opening_hours: item.opening_hours || (isTier2 ? 'Theo thực tế quán' : 'Chưa cập nhật giờ'),
    latitude: normalizeCoordinate(item.latitude, -90, 90),
    longitude: normalizeCoordinate(item.longitude, -180, 180),
    image_url: '/picture/placeholder.png',
    gallery: ['/picture/placeholder.png'],
    food_score: item.food_score ?? 0.85,
    date_score: item.date_score ?? 0.82,
    couple_score: item.group_score ?? 0.88,
    is_balanced: (item.food_score ?? 0.8) >= 0.65 && (item.date_score ?? 0.8) >= 0.65,
    review_count: item.review_count ?? 0,
    community_stars: item.community_stars,
    explanation: item.explanation,
    tags:
      item.highlight_aspects && item.highlight_aspects.length > 0
        ? item.highlight_aspects
        : [item.district, item.category || 'Hẹn hò'],
    absa_scores: {
      food: Math.round((item.food_score ?? 0.85) * 100),
      ambiance: Math.round((item.date_score ?? 0.82) * 100),
      quiet: 80,
      romantic: 85,
      view: 75,
      privacy: 80,
      service: 85,
      price: 80
    },
    highlight_reviews: [],
    rank: item.rank,
    highlight_aspects: item.highlight_aspects,
    person_a_score: item.food_score ?? undefined,
    person_b_score: item.date_score ?? undefined,
    person_a_name: personAName,
    person_b_name: personBName,
    tier: item.tier || 'tier_1_ranked',
    data_status: item.data_status || 'ranking_ready',
    source_license: item.source_license || 'Proprietary',
    price_status: item.price_status || undefined,
    rating_status: item.rating_status || undefined,
    geo_dist_km: item.geo_dist_km
  };
}

/**
 * Lớp lỗi chuẩn hóa cho các API call của Frontend
 */
export class ApiError extends Error {
  status: number;
  errorCode?: string;

  constructor(message: string, status: number, errorCode?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.errorCode = errorCode;
  }
}

/**
 * Gọi API POST /api/v1/recommendations thông qua Vite Proxy
 */
export async function getRecommendations(
  request: RecommendationRequest
): Promise<{
  restaurants: Restaurant[];
  querySummary: RecommendationApiResponse['data']['query_summary'];
}> {
  const endpoint = '/api/v1/recommendations';

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(request)
    });
  } catch (networkErr: unknown) {
    // Lỗi mạng hoặc máy chủ không phản hồi (ERR_CONNECTION_REFUSED, offline...)
    throw new ApiError(
      'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng và đảm bảo backend đang hoạt động.',
      0,
      'NETWORK_DISCONNECTED'
    );
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const serverMessage = errorData.message;

    if (response.status === 403) {
      throw new ApiError(
        serverMessage || 'Hệ thống từ chối yêu cầu truy cập (403 Forbidden). Địa chỉ truy cập chưa được cấp quyền.',
        403,
        'FORBIDDEN'
      );
    } else if (response.status === 400 || response.status === 422) {
      throw new ApiError(
        serverMessage || 'Dữ liệu yêu cầu không hợp lệ. Vui lòng kiểm tra lại thông tin hai người và ngân sách.',
        response.status,
        'VALIDATION_FAILED'
      );
    } else if (response.status === 504 || response.status === 408) {
      throw new ApiError(
        'Hệ thống AI xử lý vượt quá thời gian cho phép (Timeout). Vui lòng thử lại sau ít phút.',
        response.status,
        'GATEWAY_TIMEOUT'
      );
    } else if (response.status >= 500) {
      throw new ApiError(
        serverMessage || 'Dịch vụ gợi ý hiện đang bận hoặc gặp sự cố xử lý. Vui lòng thử lại sau.',
        response.status,
        'SERVER_ERROR'
      );
    } else {
      throw new ApiError(
        serverMessage || `Yêu cầu không thành công (Mã lỗi ${response.status}).`,
        response.status,
        'UNKNOWN_ERROR'
      );
    }
  }

  const resBody: RecommendationApiResponse = await response.json();
  if (!resBody.data || !Array.isArray(resBody.data.items)) {
    throw new ApiError('Dữ liệu trả về từ Recommendation API không hợp lệ.', 500, 'INVALID_DATA');
  }

  const restaurants = resBody.data.items.map((it) =>
    mapApiItemToRestaurant(it, request.person_a.name, request.person_b.name)
  );

  return {
    restaurants,
    querySummary: resBody.data.query_summary
  };
}

export interface ItineraryRequest {
  fixed_restaurant_id: string;
  num_stops?: number;
  date?: string;
  start_time?: string;
  total_budget_couple?: number;
  exclude_ids?: string[];
  target_vibes?: string[];
  query?: string;
  person_a?: PersonInput;
  person_b?: PersonInput;
  sandbox_v1?: boolean;
}

export interface ItineraryStopItem {
  stop_order: number;
  stop_role: string;
  role_title: string;
  stop_type: string;
  is_fixed: boolean;
  restaurant_id: string;
  name: string;
  district: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  place_category?: string | null;
  category?: string | null;
  community_stars?: number | null;
  review_count: number;
  price_min?: number | null;
  price_max?: number | null;
  price_unit: string;
  cost_couple_min?: number | null;
  cost_couple_max?: number | null;
  cost_couple_estimated?: number | null;
  estimated_cost_per_person?: number | null;
  estimated_cost_couple?: number | null;
  is_price_available: boolean;
  is_cost_certain: boolean;
  scheduled_start_time: string;
  scheduled_end_time: string;
  opening_hours_reference?: string | null;
  opening_hours?: string | null;
  hours_compatibility: string;
  is_hours_verified: boolean;
  hours_notes: string;
  opening_hours_note: string;
  travel_buffer_minutes: number;
  haversine_distance_from_previous_km?: number | null;
  google_maps_place_url: string;
}

export interface ItineraryData {
  itinerary_id: string;
  date?: string | null;
  start_time: string;
  total_stops: number;
  requested_stops: number;
  stops: ItineraryStopItem[];
  total_cost_couple_min?: number | null;
  total_cost_couple_max?: number | null;
  total_cost_couple_estimated?: number | null;
  cost_status: string;
  cost_notes: string;
  total_haversine_distance_km: number;
  distance_notes: string;
  travel_buffer_note: string;
  google_maps_full_route_url: string;
  google_maps_disclaimer: string;
  status: string;
  message: string;
  couple_personalization_notes: string;
}

export interface ItineraryApiResponse {
  status: string;
  data: ItineraryData;
}

/**
 * Gọi API POST /api/v1/itineraries/generate sinh lịch trình 2-3 chặng
 */
export async function generateItinerary(
  request: ItineraryRequest
): Promise<ItineraryData> {
  const endpoint = '/api/v1/itineraries/generate';

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(request)
    });
  } catch {
    throw new ApiError(
      'Không thể kết nối đến máy chủ khi lập lịch trình. Vui lòng kiểm tra lại dịch vụ.',
      0,
      'NETWORK_DISCONNECTED'
    );
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const serverMessage = errorData.message || errorData.detail;
    if (response.status === 404) {
      throw new ApiError(serverMessage || 'Không tìm thấy quán ăn chính đã chọn.', 404, 'NOT_FOUND');
    }
    throw new ApiError(serverMessage || `Lỗi khi sinh lịch trình (${response.status})`, response.status, 'SERVER_ERROR');
  }

  const resBody: ItineraryApiResponse = await response.json();
  if (!resBody.data || !Array.isArray(resBody.data.stops)) {
    throw new ApiError('Dữ liệu trả về từ Itinerary API không hợp lệ.', 500, 'INVALID_DATA');
  }

  return resBody.data;
}
