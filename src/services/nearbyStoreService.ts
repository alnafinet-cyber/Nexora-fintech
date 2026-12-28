import { apiRequest } from '../lib/api';
import type { NearbyStore } from '../lib/discountMath';

export interface NearbyStoresResult {
  configured: boolean;
  status: 'ok' | 'unconfigured' | 'empty' | 'unavailable';
  message: string;
  stores: NearbyStore[];
}

export async function searchNearbyStores(params: {
  category: string;
  cityArea: string;
  latitude?: number | null;
  longitude?: number | null;
}): Promise<NearbyStoresResult> {
  try {
    return await apiRequest<NearbyStoresResult>('/api/discounts/nearby-stores', {
      method: 'POST',
      body: JSON.stringify({
        category: params.category.trim(),
        cityArea: params.cityArea.trim(),
        latitude: params.latitude ?? null,
        longitude: params.longitude ?? null,
      }),
    });
  } catch {
    return {
      configured: true,
      status: 'unavailable',
      message: 'Location unavailable. Enter your city to discover nearby stores.',
      stores: [],
    };
  }
}
