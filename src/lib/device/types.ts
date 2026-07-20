/**
 * Device-health skeleton: the contracts the future Capacitor bridge fills in.
 * See UPCOMING_FEATURES_README.md for the implementation plan.
 */

/** Daily-aggregate metric kinds, split by what hardware can provide them. */
export type DeviceMetricKind =
  | "STEPS"
  | "DISTANCE_M"
  | "ACTIVE_KCAL"
  | "SLEEP_MIN"
  | "HEART_RATE_AVG"
  | "HEART_RATE_RESTING"
  | "WORKOUT_MIN";

/** Metrics a bare phone can measure (motion coprocessor, no wearable). */
export const PHONE_METRICS: DeviceMetricKind[] = ["STEPS", "DISTANCE_M", "ACTIVE_KCAL", "SLEEP_MIN"];

/** Metrics that require a paired watch/band (Apple Watch, Galaxy Watch…). */
export const WATCH_METRICS: DeviceMetricKind[] = ["HEART_RATE_AVG", "HEART_RATE_RESTING", "WORKOUT_MIN"];

export interface DailySample {
  dateISO: string; // YYYY-MM-DD
  kind: DeviceMetricKind;
  value: number;
  source: "PHONE" | "WATCH" | "MANUAL";
}

/**
 * The provider the mobile shell implements.
 * - iOS → HealthKit via a Capacitor plugin
 * - Android → Health Connect via a Capacitor plugin
 * The web build always gets the stub (unavailable).
 */
export interface DeviceHealthProvider {
  /** e.g. "stub" | "healthkit" | "health-connect" */
  readonly name: string;
  /** True when running inside the native shell with the platform API present. */
  isAvailable(): Promise<boolean>;
  /** True when a wearable is paired and contributing samples. */
  hasWatch(): Promise<boolean>;
  /** Ask the OS permission sheet for the given kinds. Returns granted kinds. */
  requestPermissions(kinds: DeviceMetricKind[]): Promise<DeviceMetricKind[]>;
  /** Read daily aggregates for a date range (inclusive). */
  readDaily(kinds: DeviceMetricKind[], fromISO: string, toISO: string): Promise<DailySample[]>;
}
