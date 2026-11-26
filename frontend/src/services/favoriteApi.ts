import { fetchWithAuth } from './apiClient';

export interface FavoriteRestaurantItem {
  id: number;
  restaurant_id: string;
  restaurant_name: string;
  district?: string;
  address?: string;
  category?: string;
  image_url?: string;
  price_min?: number;
  price_max?: number;
  community_stars?: number;
  created_at?: string;
}

export interface AddFavoritePayload {
  restaurant_id: string;
  restaurant_name: string;
  district?: string;
  address?: string;
  category?: string;
  image_url?: string;
  price_min?: number;
  price_max?: number;
  community_stars?: number;
}

/**
 * Lấy danh sách quán ăn yêu thích của người dùng.
 */
export async function getFavorites(page?: number, size?: number): Promise<FavoriteRestaurantItem[]> {
  const query = page !== undefined && size !== undefined ? `?page=${page}&size=${size}&sort=createdAt,desc` : '';
  const res: any = await fetchWithAuth(`/api/v1/users/favorites${query}`);
  if (Array.isArray(res)) return res;
  return res?.data || [];
}

/**
 * Thêm quán ăn vào danh sách yêu thích.
 */
export async function addFavorite(payload: AddFavoritePayload): Promise<FavoriteRestaurantItem> {
  const res: any = await fetchWithAuth('/api/v1/users/favorites', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  return res?.data || res;
}

/**
 * Xóa quán ăn khỏi danh sách yêu thích theo ID bản ghi hoặc mã quán.
 */
export async function removeFavorite(id: number | string): Promise<void> {
  await fetchWithAuth(`/api/v1/users/favorites/${id}`, {
    method: 'DELETE'
  });
}
