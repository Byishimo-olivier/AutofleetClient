import { apiClient, STATIC_BASE_URL } from "./apiClient";

/**
 * One place for reading vehicles from the public API (GET /api/vehicles and
 * GET /api/vehicles/:id). The landing page, the customer home page, the
 * Vehicles page and the vehicle details page all use these helpers so they
 * see exactly the same data.
 */

export interface VehicleQuery {
  page?: number;
  limit?: number;
  search?: string;
  type?: string;
  location?: string;
  listing_type?: "rent" | "sale";
  status?: string;
  pickupDate?: string;
  returnDate?: string;
  sortBy?: string;
  sortOrder?: "ASC" | "DESC";
  /** Signed-in owner's own fleet, all statuses (requires auth). */
  ownerOnly?: boolean;
}

export interface VehicleList {
  vehicles: any[];
  totalPages: number;
  total: number;
}

export async function listVehicles(query: VehicleQuery = {}): Promise<VehicleList> {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") params.set(k, String(v));
  });
  const res = await apiClient.get<any>(`/vehicles?${params.toString()}`);
  if (res?.success && Array.isArray(res.data?.vehicles)) {
    const p = res.data.pagination || {};
    return { vehicles: res.data.vehicles, totalPages: p.totalPages || 1, total: p.totalVehicles ?? res.data.vehicles.length };
  }
  return { vehicles: [], totalPages: 1, total: 0 };
}

export async function getVehicle(id: string | number): Promise<any | null> {
  const res = await apiClient.get<any>(`/vehicles/${encodeURIComponent(String(id))}`);
  return res?.success && res.data ? res.data : null;
}

/* ----------------------------------------------------------- helpers */

export const FALLBACK_VEHICLE_IMG = "https://placehold.co/960x600/f3f4f6/9ca3af?text=No+photo";

export const resolveImage = (img?: string | null) => {
  if (!img) return FALLBACK_VEHICLE_IMG;
  if (/^https?:\/\//.test(img) || img.startsWith("data:")) return img;
  return `${STATIC_BASE_URL}${img.startsWith("/") ? img : `/${img}`}`;
};

export const vehicleImages = (v: any): string[] => {
  let imgs: any = v?.images;
  if (typeof imgs === "string") {
    try {
      imgs = JSON.parse(imgs);
    } catch {
      imgs = imgs.split(",").map((s: string) => s.trim());
    }
  }
  const list = (Array.isArray(imgs) ? imgs : []).filter(Boolean);
  if (!list.length && v?.image) list.push(v.image);
  return list.map(resolveImage);
};

export const isForSale = (v: any) => v?.listing_type === "sale";
export const vehiclePrice = (v: any) => Number(isForSale(v) ? v?.selling_price ?? v?.price : v?.price ?? v?.daily_rate) || 0;
export const isUnavailable = (v: any) => v?.status === "Rented" || v?.status === "Sold";

/* Trip details carried from the details page to the booking page (survives a login redirect). */

export interface TripDraft {
  vehicleId: string;
  pickupLocation: string;
  dropoffLocation: string;
  pickupDate: string;
  returnDate: string;
  pickupTime: string;
  returnTime: string;
}

const TRIP_KEY = "autofleet_trip";

export const saveTrip = (trip: TripDraft) => sessionStorage.setItem(TRIP_KEY, JSON.stringify(trip));

export const loadTrip = (vehicleId?: string | number): TripDraft | null => {
  try {
    const t = JSON.parse(sessionStorage.getItem(TRIP_KEY) || "null");
    return t && (vehicleId === undefined || String(t.vehicleId) === String(vehicleId)) ? t : null;
  } catch {
    return null;
  }
};
