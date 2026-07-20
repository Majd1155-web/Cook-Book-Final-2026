# Upcoming Mobile Health Features

The plan for turning the MOBILE build into a true device-connected health app. The skeleton
for all of this already ships: flip `NEXT_PUBLIC_APP_PLATFORM="MOBILE"` (build-time flag,
rebuild required) and the Health page grows a **Device health** section, `/api/device/sync`
goes live, and the tour gains its device step.

## What the skeleton already contains

| Piece | Where | Status |
|---|---|---|
| Platform flag | `src/lib/platform.ts` (`isMobileApp()`) | ✅ working |
| Provider contract | `src/lib/device/types.ts` (`DeviceHealthProvider`, metric kinds split by tier) | ✅ defined |
| Provider selection | `src/lib/device/provider.ts` (native shell registers on `window.__saltEmberHealth`; stub otherwise) | ✅ working |
| Stub provider | `src/lib/device/stub.ts` | ✅ working |
| Sync endpoint | `POST /api/device/sync` — idempotent daily aggregates, zod-validated, auth-guarded, 503 on WEBSITE builds | ✅ working |
| Storage | `DeviceMetric` model (`userId+date+kind` unique, `PHONE/WATCH/MANUAL` source) | ✅ migrated |
| UI | `src/components/DeviceHealth.tsx` — two capability tiers, lights up when data exists | ✅ working |

## The two capability tiers (matches the UI)

**Phone-only — works for everyone, no wearable:** steps, distance, active energy, sleep
(phone-detected sleep is coarser than watch sleep; label it as such). Sources: iPhone motion
coprocessor via HealthKit; Android via Health Connect (Samsung Health feeds it automatically
on Samsung phones).

**Watch-required — unlocked by a paired wearable:** average heart rate, resting heart rate,
workout minutes (later: HRV, VO₂max estimates). Sources: Apple Watch → HealthKit;
Galaxy Watch → Health Connect. The UI already distinguishes "app not connected" from
"connected but no watch paired" via `provider.hasWatch()`.

## Implementation plan (when you're ready)

1. **Wrap the app in Capacitor** (`npx cap init`, add iOS/Android platforms). The web build
   stays untouched — Capacitor is a shell around the same Next.js output.
2. **Install health plugins** — a HealthKit plugin (iOS) and a Health Connect plugin
   (Android). In the native bootstrap, implement `DeviceHealthProvider` with them and assign
   it to `window.__saltEmberHealth`. That single assignment activates the whole UI.
3. **Sync loop** — on app foreground (and via background delivery where granted): call
   `provider.readDaily(kinds, from, to)` for the last 7 days and POST the samples to
   `/api/device/sync`. Idempotent — re-syncs overwrite, never duplicate.
4. **Permissions** — request only the kinds the user enables; both OSes show their own
   permission sheets. Store nothing until granted.
5. **Store review** — Apple: HealthKit usage strings + privacy policy URL required; data may
   not be used for advertising. Google: Health Connect permission declaration form.
   Both routine.
6. **Wire into intelligence** — feed `DeviceMetric` into `getProgressStats`, the weekly
   report stats, and the coach context (all designed to accept new inputs); active energy can
   then adjust daily calorie targets (TDEE from measured activity instead of the static
   multiplier).

## Constraints to respect (learned the hard way by every big health app)

- **No heart rate without a wearable** — phones don't carry the sensor; camera-PPG tricks are
  unreliable and app stores reject them.
- **"Real-time" means periodic sync**, not streaming — both OSes throttle background work.
- **Never diagnose.** Presenting data is fine; interpreting symptoms crosses into regulated
  medical-device territory (FDA/CE). Keep the coach's disclaimers.

## Other upcoming candidates (not yet skeletoned)

- **Barcode scanning** onto the diary — OpenFoodFacts API (free) + camera; on Android the web
  `BarcodeDetector` API works, iOS needs the native shell. Natural MOBILE-flag feature.
- **Push reminders** (log lunch, weigh-in day, water nudges) — needs the native shell for
  reliable delivery.
- **Offline recipe cache** — service worker for cook mode without signal.
