/**
 * Platform flag. NEXT_PUBLIC_APP_PLATFORM is inlined at BUILD time:
 *  - "WEBSITE" (default): the app behaves as a pure web app / PWA.
 *  - "MOBILE": additionally surfaces the Device Health section and the
 *    /api/device/sync endpoint that the future Capacitor bridge will use.
 * Changing the flag requires a rebuild (`npm run build`) or dev restart.
 */
export function isMobileApp(): boolean {
  return (process.env.NEXT_PUBLIC_APP_PLATFORM ?? "WEBSITE").toUpperCase() === "MOBILE";
}
