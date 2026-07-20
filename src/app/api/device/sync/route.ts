import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isMobileApp } from "@/lib/platform";

export const runtime = "nodejs";

/**
 * DEVICE HEALTH SYNC — skeleton endpoint, live only on MOBILE builds.
 *
 * Contract for the future Capacitor bridge: after reading HealthKit /
 * Health Connect daily aggregates on-device, POST them here in batches.
 * Idempotent per (user, date, kind) — re-syncing overwrites, never duplicates.
 */
const SampleSchema = z.object({
  dateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  kind: z.enum([
    "STEPS",
    "DISTANCE_M",
    "ACTIVE_KCAL",
    "SLEEP_MIN",
    "HEART_RATE_AVG",
    "HEART_RATE_RESTING",
    "WORKOUT_MIN",
  ]),
  value: z.number().min(0).max(1_000_000),
  source: z.enum(["PHONE", "WATCH", "MANUAL"]).default("PHONE"),
});
const BodySchema = z.object({ samples: z.array(SampleSchema).min(1).max(500) });

export async function POST(req: Request) {
  if (!isMobileApp()) {
    return NextResponse.json(
      { error: "Device sync is only available in the mobile app build (NEXT_PUBLIC_APP_PLATFORM=MOBILE)." },
      { status: 503 }
    );
  }
  const session = await getServerSession(authOptions);
  const su = session?.user as any;
  if (!su?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad samples" }, { status: 400 });

  let upserted = 0;
  for (const s of parsed.data.samples) {
    await prisma.deviceMetric.upsert({
      where: {
        userId_date_kind: {
          userId: su.id,
          date: new Date(`${s.dateISO}T00:00:00.000Z`),
          kind: s.kind,
        },
      },
      update: { value: s.value, source: s.source, syncedAt: new Date() },
      create: {
        userId: su.id,
        date: new Date(`${s.dateISO}T00:00:00.000Z`),
        kind: s.kind,
        value: s.value,
        source: s.source,
      },
    });
    upserted++;
  }
  return NextResponse.json({ ok: true, upserted });
}
