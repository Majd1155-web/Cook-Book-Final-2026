import { isMobileApp } from "../platform";
import { stubProvider } from "./stub";
import type { DeviceHealthProvider } from "./types";

/**
 * Provider selection. When the Capacitor shell lands, it will register a real
 * provider on `window.__saltEmberHealth` (implementing DeviceHealthProvider);
 * until then — and always on the pure website build — the stub answers.
 *
 * Future wiring (see UPCOMING_FEATURES_README.md):
 *   iOS    → capacitor-plugin-healthkit  → window.__saltEmberHealth
 *   Android→ capacitor-health-connect    → window.__saltEmberHealth
 */
export function getHealthProvider(): DeviceHealthProvider {
  if (isMobileApp() && typeof window !== "undefined") {
    const injected = (window as any).__saltEmberHealth as DeviceHealthProvider | undefined;
    if (injected) return injected;
  }
  return stubProvider;
}
