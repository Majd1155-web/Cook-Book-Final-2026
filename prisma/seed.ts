/**
 * Creates a household + the two starter accounts from env vars.
 * Run with: npm run db:seed
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";

const prisma = new PrismaClient();

function makeInviteCode(): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

async function main() {
  const u1email = process.env.SEED_USER1_EMAIL?.toLowerCase().trim();
  if (!u1email) {
    console.warn("SEED_USER1_* env vars missing — nothing to seed.");
    return;
  }

  // Reuse user 1's household if they already exist; otherwise create one.
  const existing = await prisma.user.findUnique({ where: { email: u1email } });
  const household = existing
    ? await prisma.household.findUniqueOrThrow({ where: { id: existing.householdId } })
    : await prisma.household.create({
        data: {
          name: process.env.SEED_HOUSEHOLD_NAME || "Our Kitchen",
          inviteCode: makeInviteCode(),
        },
      });

  for (const n of [1, 2] as const) {
    const name = process.env[`SEED_USER${n}_NAME`];
    const email = process.env[`SEED_USER${n}_EMAIL`]?.toLowerCase().trim();
    const password = process.env[`SEED_USER${n}_PASSWORD`];
    if (!name || !email || !password) {
      console.warn(`SEED_USER${n}_* env vars missing — skipping user ${n}.`);
      continue;
    }
    const passwordHash = await bcrypt.hash(password, 12);
    await prisma.user.upsert({
      where: { email },
      update: { name, passwordHash },
      create: {
        name,
        email,
        passwordHash,
        householdId: household.id,
        role: n === 1 ? "OWNER" : "MEMBER",
      },
    });
    console.log(`✓ User ${n} ready: ${name} <${email}>`);
  }

  const starterTags = [
    "breakfast", "lunch", "dinner", "dessert", "snack",
    "quick", "high-protein", "vegetarian", "comfort", "weeknight",
  ];
  for (const name of starterTags) {
    await prisma.tag.upsert({
      where: { householdId_name: { householdId: household.id, name } },
      update: {},
      create: { householdId: household.id, name },
    });
  }
  console.log(`✓ Household "${household.name}" ready — invite code: ${household.inviteCode}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
