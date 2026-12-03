/**
 * Feature switches.
 *
 * Subscriptions (owner plans, "PRO features", admin subscription management) are
 * paused until the platform needs paid plans. All the code is kept; to bring it back:
 *   - frontend/.env  →  VITE_ENABLE_SUBSCRIPTIONS=true
 *   - backend/.env   →  SUBSCRIPTIONS_ENABLED=true
 * then restart both.
 */
export const FEATURES = {
  subscriptions: import.meta.env.VITE_ENABLE_SUBSCRIPTIONS === "true",
} as const;
