/**
 * Creates the first owner on a brand-new production database, so nobody can grab the public
 * /setup page before you do. Runs on every deploy but does nothing once any user exists, or when
 * the variables are not set (then /setup works as usual).
 *
 * Set OWNER_NAME, OWNER_EMAIL and OWNER_PASSWORD in Railway Variables, deploy, sign in, then
 * delete OWNER_PASSWORD from the Variables.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { PASSWORD_MAX, PASSWORD_MIN } from "../src/lib/auth/constants";
import { hashPassword } from "../src/lib/auth/password";

async function main() {
  const name = process.env.OWNER_NAME?.trim();
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD;
  if (!name && !email && !password) {
    console.log("bootstrap-owner: OWNER_* not set, skipping (use /setup to create the owner).");
    return;
  }
  if (!name || name.length < 2 || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
    throw new Error("bootstrap-owner: set all of OWNER_NAME, OWNER_EMAIL (valid) and OWNER_PASSWORD, or none of them.");
  }
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
    throw new Error(`bootstrap-owner: OWNER_PASSWORD must be ${PASSWORD_MIN}-${PASSWORD_MAX} characters.`);
  }

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  try {
    if ((await db.user.count()) > 0) {
      console.log("bootstrap-owner: users already exist, nothing to do.");
      return;
    }
    await db.user.create({ data: { name, email, role: "OWNER", passwordHash: await hashPassword(password) } });
    console.log(`bootstrap-owner: created owner ${email}. Now remove OWNER_PASSWORD from the Variables.`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
