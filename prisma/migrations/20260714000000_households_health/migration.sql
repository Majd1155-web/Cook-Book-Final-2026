-- Multi-tenancy (households), pantry restructure, health profiles, coach chat.
-- Data-preserving: existing users/recipes/tags/plans/shopping are moved into
-- a "legacy" household so nothing is lost on upgrade.

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OWNER', 'MEMBER');

-- CreateEnum
CREATE TYPE "Sex" AS ENUM ('FEMALE', 'MALE');

-- CreateEnum
CREATE TYPE "Activity" AS ENUM ('SEDENTARY', 'LIGHT', 'MODERATE', 'ACTIVE', 'VERY_ACTIVE');

-- CreateEnum
CREATE TYPE "Goal" AS ENUM ('LOSE', 'MAINTAIN', 'GAIN');

-- CreateTable
CREATE TABLE "Household" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Household_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PantryItem" (
    "householdId" TEXT NOT NULL,
    "ingredientId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PantryItem_pkey" PRIMARY KEY ("householdId","ingredientId")
);

-- CreateTable
CREATE TABLE "HealthProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sex" "Sex" NOT NULL,
    "birthYear" INTEGER NOT NULL,
    "heightCm" DOUBLE PRECISION NOT NULL,
    "weightKg" DOUBLE PRECISION NOT NULL,
    "activity" "Activity" NOT NULL DEFAULT 'LIGHT',
    "goal" "Goal" NOT NULL DEFAULT 'MAINTAIN',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HealthProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoachMessage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoachMessage_pkey" PRIMARY KEY ("id")
);

-- Add tenant columns (nullable first, backfilled below)
ALTER TABLE "User" ADD COLUMN "householdId" TEXT,
ADD COLUMN "role" "Role" NOT NULL DEFAULT 'MEMBER';
ALTER TABLE "Recipe" ADD COLUMN "householdId" TEXT;
ALTER TABLE "Tag" ADD COLUMN "householdId" TEXT;
ALTER TABLE "MealPlanEntry" ADD COLUMN "householdId" TEXT;
ALTER TABLE "ShoppingListItem" ADD COLUMN "householdId" TEXT;

-- Backfill: move all existing data into one legacy household
INSERT INTO "Household" ("id", "name", "inviteCode")
SELECT 'legacy-household', 'Our Kitchen', upper(substr(md5(random()::text), 1, 8))
WHERE EXISTS (SELECT 1 FROM "User");

UPDATE "User" SET "householdId" = 'legacy-household' WHERE "householdId" IS NULL;
UPDATE "User" SET "role" = 'OWNER'
WHERE "id" = (SELECT "id" FROM "User" ORDER BY "createdAt" ASC LIMIT 1);
UPDATE "Recipe" SET "householdId" = 'legacy-household' WHERE "householdId" IS NULL;
UPDATE "Tag" SET "householdId" = 'legacy-household' WHERE "householdId" IS NULL;
UPDATE "MealPlanEntry" SET "householdId" = 'legacy-household' WHERE "householdId" IS NULL;
UPDATE "ShoppingListItem" SET "householdId" = 'legacy-household' WHERE "householdId" IS NULL;

INSERT INTO "PantryItem" ("householdId", "ingredientId")
SELECT 'legacy-household', "id" FROM "Ingredient" WHERE "onHand" = true;

-- Enforce NOT NULL now that rows are backfilled
ALTER TABLE "User" ALTER COLUMN "householdId" SET NOT NULL;
ALTER TABLE "Recipe" ALTER COLUMN "householdId" SET NOT NULL;
ALTER TABLE "Tag" ALTER COLUMN "householdId" SET NOT NULL;
ALTER TABLE "MealPlanEntry" ALTER COLUMN "householdId" SET NOT NULL;
ALTER TABLE "ShoppingListItem" ALTER COLUMN "householdId" SET NOT NULL;

-- Drop replaced structures
ALTER TABLE "Ingredient" DROP COLUMN "onHand";
DROP INDEX "Tag_name_key";
DROP INDEX "MealPlanEntry_date_idx";

-- CreateIndex
CREATE UNIQUE INDEX "Household_inviteCode_key" ON "Household"("inviteCode");
CREATE UNIQUE INDEX "HealthProfile_userId_key" ON "HealthProfile"("userId");
CREATE INDEX "CoachMessage_userId_createdAt_idx" ON "CoachMessage"("userId", "createdAt");
CREATE INDEX "Recipe_householdId_idx" ON "Recipe"("householdId");
CREATE UNIQUE INDEX "Tag_householdId_name_key" ON "Tag"("householdId", "name");
CREATE INDEX "MealPlanEntry_householdId_date_idx" ON "MealPlanEntry"("householdId", "date");
CREATE INDEX "ShoppingListItem_householdId_idx" ON "ShoppingListItem"("householdId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Recipe" ADD CONSTRAINT "Recipe_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Tag" ADD CONSTRAINT "Tag_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PantryItem" ADD CONSTRAINT "PantryItem_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PantryItem" ADD CONSTRAINT "PantryItem_ingredientId_fkey" FOREIGN KEY ("ingredientId") REFERENCES "Ingredient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MealPlanEntry" ADD CONSTRAINT "MealPlanEntry_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShoppingListItem" ADD CONSTRAINT "ShoppingListItem_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "Household"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "HealthProfile" ADD CONSTRAINT "HealthProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CoachMessage" ADD CONSTRAINT "CoachMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
