import { apiClient } from "./apiClient";

/** Thin wrappers around the owner-dashboard endpoints (backend: *-mongodb.js routes). */

const unwrap = <T,>(res: any, fallback: T): T => (res?.success ? (res.data as T) : fallback);
const qs = (o: Record<string, any>) => {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => v !== undefined && v !== null && v !== "" && p.set(k, String(v)));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export type BookingStatus = "pending" | "confirmed" | "active" | "completed" | "cancelled";

export interface BookingRow {
  id: string;
  status: BookingStatus;
  start_date: string;
  end_date: string;
  duration_days: number;
  total_amount: number;
  pickup_location?: string;
  payment_method?: string;
  payment_status?: string;
  listing_type?: "rent" | "sale";
  created_at?: string;
  make?: string;
  model?: string;
  year?: number;
  license_plate?: string;
  image?: string | null;
  vehicle_id: string;
  customer_first_name?: string;
  customer_last_name?: string;
  customer_email?: string;
  customer_phone?: string;
  telephone?: string;
}

export const ownerApi = {
  dashboard: async () => unwrap<any>(await apiClient.get("/analytics/dashboard/data"), null),
  summary: async (months = 6) => unwrap<any>(await apiClient.get(`/analytics/dashboard/summary${qs({ months })}`), null),

  bookings: async (q: { page?: number; limit?: number; status?: string; search?: string; vehicleId?: string }) =>
    unwrap<{ bookings: BookingRow[]; pagination: { page: number; total: number; totalPages: number } }>(
      await apiClient.get(`/bookings${qs(q)}`),
      { bookings: [], pagination: { page: 1, total: 0, totalPages: 1 } }
    ),
  bookingStats: async () => unwrap<any>(await apiClient.get("/bookings/stats/overview"), null),
  setBookingStatus: async (id: string, status: BookingStatus) => {
    const res = await apiClient.put(`/bookings/${id}/status`, { status });
    if (!res.success) throw new Error(res.message || "Could not update booking");
    return res.data as BookingRow;
  },

  feedback: async (q: { page?: number; limit?: number; rating?: number | string; replied?: string; search?: string }) =>
    unwrap<{ feedback: any[]; pagination: { page: number; total: number; totalPages: number } }>(
      await apiClient.get(`/feedback${qs(q)}`),
      { feedback: [], pagination: { page: 1, total: 0, totalPages: 1 } }
    ),
  feedbackStats: async () => unwrap<any>(await apiClient.get("/feedback/stats/overview"), null),
  reply: async (id: string, reply: string) => {
    const res = await apiClient.put(`/feedback/${id}/reply`, { reply });
    if (!res.success) throw new Error(res.message || "Could not save reply");
    return res.data as Record<string, any>;
  },

  plans: async () => unwrap<any[]>(await apiClient.get("/subscriptions/plans"), []),
  subscription: async () => unwrap<any>(await apiClient.get("/subscriptions/status"), null),
  subscriptionHistory: async () => unwrap<any[]>(await apiClient.get("/subscriptions/my-subscription"), []),
  subscribe: async (body: { planId: string; paymentMethod?: "mobile" | "card"; phoneNumber?: string }) => {
    const res = await apiClient.post("/subscriptions/subscribe", body);
    if (!res.success) throw new Error(res.message || "Could not start subscription");
    return res.data as any;
  },
};

/** Turn an apiClient error ({status, message}) into a readable sentence. */
export const errorText = (e: any, fallback = "Something went wrong. Please try again.") =>
  (typeof e?.message === "string" && e.message && !/^HTTP \d+$/.test(e.message) ? e.message : null) || fallback;
