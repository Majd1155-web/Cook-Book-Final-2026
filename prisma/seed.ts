/**
 * Creates (or updates) the two household accounts from env vars.
 * Run with: npm run db:seed
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function upsertUser(n: 1 | 2) {
  const name = process.env[`SEED_USER${n}_NAME`];
  const email = process.env[`SEED_USER${n}_EMAIL`]?.toLowerCase().trim();
  const password = process.env[`SEED_USER${n}_PASSWORD`];
  if (!name || !email || !password) {
    console.warn(`SEED_USER${n}_* env vars missing — skipping user ${n}.`);
    return;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await prisma.user.upsert({
    where: { email },
    update: { name, passwordHash },
    create: { name, email, passwordHash },
  });
  console.log(`✓ User ${n} ready: ${name} <${email}>`);
}

async function main() {
  await upsertUser(1);
  await upsertUser(2);

  const starterTags = [
    "breakfast", "lunch", "dinner", "dessert", "snack",
    "quick", "high-protein", "vegetarian", "comfort", "weeknight",
  ];
  for (const name of starterTags) {
    await prisma.tag.upsert({ where: { name }, update: {}, create: { name } });
  }
  console.log(`✓ ${starterTags.length} starter tags ready`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
