import { fetchWithAuth } from './apiClient';
import { ItineraryData } from './recommendationApi';

export interface SavedItinerarySummary {
  id: string | number;
  title: string;
  trip_date?: string;
  start_time?: string;
  total_stops: number;
  total_cost_min?: number;
  total_cost_max?: number;
  total_distance_km?: number;
  notes?: string;
  created_at: string;
  updated_at?: string;
  itinerary_data?: Record<string, any>;
}

export interface SavedItineraryDetail {
  id: string | number;
  title: string;
  trip_date?: string;
  start_time?: string;
  total_stops: number;
  total_cost_min?: number;
  total_cost_max?: number;
  total_distance_km?: number;
  notes?: string;
  itinerary_data: Record<string, any>;
  created_at: string;
  updated_at?: string;
}

export interface CreateSavedItineraryPayload {
  title: string;
  trip_date?: string;
  start_time?: string;
  total_stops?: number;
  total_cost_min?: number;
  total_cost_max?: number;
  total_distance_km?: number;
  notes?: string;
  itinerary_data: Record<string, any>;
}

/**
 * Lấy danh sách lịch trình đã lưu của người dùng.
 */
export async function getSavedItineraries(page?: number, size?: number): Promise<SavedItinerarySummary[]> {
  const query = page !== undefined && size !== undefined ? `?page=${page}&size=${size}&sort=createdAt,desc` : '';
  const res: any = await fetchWithAuth(`/api/v1/users/itineraries${query}`);
  if (Array.isArray(res)) return res;
  return res?.data || [];
}

/**
 * Lấy chi tiết lịch trình đã lưu kèm toàn bộ dữ liệu snapshot JSON.
 */
export async function getSavedItineraryDetail(id: string | number): Promise<SavedItineraryDetail> {
  const res: any = await fetchWithAuth(`/api/v1/users/itineraries/${id}`);
  return res?.data || res;
}

/**
 * Lưu lịch trình mới vào tài khoản.
 */
export async function createSavedItinerary(payload: CreateSavedItineraryPayload): Promise<SavedItineraryDetail> {
  const res: any = await fetchWithAuth('/api/v1/users/itineraries', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  return res?.data || res;
}

/**
 * Cập nhật tên hoặc ghi chú của lịch trình đã lưu.
 */
export async function updateSavedItinerary(
  id: string | number,
  payload: Partial<CreateSavedItineraryPayload>
): Promise<SavedItineraryDetail> {
  const res: any = await fetchWithAuth(`/api/v1/users/itineraries/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  return res?.data || res;
}

/**
 * Xóa lịch trình đã lưu theo ID.
 */
export async function deleteSavedItinerary(id: string | number): Promise<void> {
  await fetchWithAuth(`/api/v1/users/itineraries/${id}`, {
    method: 'DELETE'
  });
}
