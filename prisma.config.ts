import "dotenv/config";
import { defineConfig } from "prisma/config";

// `prisma generate` runs during `npm ci` (postinstall), where Railway may not expose DATABASE_URL yet, and
// generating the client never connects to the database, so a placeholder is allowed here. Anything that does
// connect (`migrate deploy`, the app, `next build`) still needs the real DATABASE_URL and fails without it.
const url = process.env.DATABASE_URL ?? "postgresql://placeholder:placeholder@localhost:5432/placeholder";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: { url },
});
