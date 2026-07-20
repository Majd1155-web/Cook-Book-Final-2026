-- Food diary, water tracking, weekly AI reports, and the device-health
-- skeleton tables the future mobile bridge will populate.

ALTER TYPE "Slot" ADD VALUE 'SNACK';

CREATE TYPE "DiarySource" AS ENUM ('RECIPE', 'AI_TEXT', 'AI_PHOTO', 'MANUAL');
CREATE TYPE "DeviceMetricKind" AS ENUM ('STEPS', 'DISTANCE_M', 'ACTIVE_KCAL', 'SLEEP_MIN', 'HEART_RATE_AVG', 'HEART_RATE_RESTING', 'WORKOUT_MIN');
CREATE TYPE "DeviceSource" AS ENUM ('PHONE', 'WATCH', 'MANUAL');

CREATE TABLE "DiaryEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "slot" "Slot" NOT NULL,
    "recipeId" TEXT,
    "servings" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "title" TEXT NOT NULL,
    "calories" DOUBLE PRECISION NOT NULL,
    "protein" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "carbs" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "fat" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "fiber" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "source" "DiarySource" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DiaryEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DiaryEntry_userId_date_idx" ON "DiaryEntry"("userId", "date");
ALTER TABLE "DiaryEntry" ADD CONSTRAINT "DiaryEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DiaryEntry" ADD CONSTRAINT "DiaryEntry_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "WaterLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "glasses" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "WaterLog_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WaterLog_userId_date_key" ON "WaterLog"("userId", "date");
ALTER TABLE "WaterLog" ADD CONSTRAINT "WaterLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "WeeklyReport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "content" TEXT NOT NULL,
    "stats" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WeeklyReport_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WeeklyReport_userId_weekStart_key" ON "WeeklyReport"("userId", "weekStart");
ALTER TABLE "WeeklyReport" ADD CONSTRAINT "WeeklyReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "DeviceMetric" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "kind" "DeviceMetricKind" NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "source" "DeviceSource" NOT NULL DEFAULT 'PHONE',
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeviceMetric_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DeviceMetric_userId_date_kind_key" ON "DeviceMetric"("userId", "date", "kind");
CREATE INDEX "DeviceMetric_userId_date_idx" ON "DeviceMetric"("userId", "date");
ALTER TABLE "DeviceMetric" ADD CONSTRAINT "DeviceMetric_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
