import type { DailySample, DeviceHealthProvider, DeviceMetricKind } from "./types";

/** The web/no-bridge provider: everything politely unavailable. */
export const stubProvider: DeviceHealthProvider = {
  name: "stub",
  async isAvailable() {
    return false;
  },
  async hasWatch() {
    return false;
  },
  async requestPermissions(_kinds: DeviceMetricKind[]) {
    return [];
  },
  async readDaily(): Promise<DailySample[]> {
    return [];
  },
};
