import "server-only";
import { aiSecretReady } from "@/lib/ai/crypto";
import { PROVIDERS } from "@/lib/ai/providers";
import { getAiSettings, keyStatus } from "@/lib/ai/settings";
import { idleLockMs } from "@/lib/auth/idle";
import { db } from "@/lib/db";
import { trackingSnapshot } from "@/lib/tracking/snapshot";

export type CheckStatus = "ok" | "warn" | "info";
export type Check = { key: string; label: string; status: CheckStatus; detail: string };
export type StatusGroup = { title: string; checks: Check[] };

const check = (key: string, label: string, status: CheckStatus, detail: string): Check => ({ key, label, status, detail });

/** A plain-English health and readiness report for the owner. Never includes secret values. */
export async function getSystemStatus(h: Headers): Promise<{ groups: StatusGroup[]; warnings: number; build: string | null }> {
  const host = (h.get("host") ?? "").split(":")[0];
  const local = host === "localhost" || host === "127.0.0.1";
  const https = (h.get("x-forwarded-proto") ?? "").split(",")[0].trim() === "https";
  const prod = process.env.NODE_ENV === "production";

  const [owners, users, neverSignedIn, sampleCustomers, activeSessions, ai, aiKeys, lastTest, migrations] = await Promise.all([
    db.user.count({ where: { role: "OWNER", isActive: true } }),
    db.user.count({ where: { isActive: true } }),
    db.user.count({ where: { isActive: true, lastLoginAt: null } }),
    db.customer.count({ where: { name: { startsWith: "Sample " } } }),
    db.session.count({ where: { expiresAt: { gt: new Date() } } }),
    getAiSettings(),
    keyStatus(),
    db.aiRun.findFirst({ where: { kind: "test" }, orderBy: { createdAt: "desc" } }),
    db.$queryRaw<{ n: bigint; last: string | null }[]>`SELECT count(*) AS n, max(migration_name) AS last FROM _prisma_migrations WHERE finished_at IS NOT NULL`.catch(() => null),
  ]);

  const security: Check[] = [
    prod ? check("mode", "Running in production mode", "ok", "The app is running with production settings.") : check("mode", "Running in production mode", "warn", "NODE_ENV is not production. Set NODE_ENV=production in Railway Variables."),
    https ? check("https", "Secure connection (HTTPS)", "ok", "You are connected over HTTPS.")
      : local ? check("https", "Secure connection (HTTPS)", "info", "This is a local address, so HTTPS is not expected here.")
      : check("https", "Secure connection (HTTPS)", "warn", "This page was not reached over HTTPS. Use the https:// address so passwords are encrypted on the way."),
    process.env.OWNER_PASSWORD ? check("ownerpw", "First owner password variable", "warn", "OWNER_PASSWORD is still set in the server variables. Delete it now that you can sign in.")
      : check("ownerpw", "First owner password variable", "ok", "OWNER_PASSWORD is not stored in the server variables."),
    owners >= 2 ? check("owners", "Owners", "ok", `${owners} active owners.`) : check("owners", "Owners", "warn", "Only one active owner. If that password is lost nobody can manage users. Add a second owner you trust under Settings > Users."),
    sampleCustomers > 0 ? check("sample", "Sample data", "warn", `${sampleCustomers} sample customer${sampleCustomers === 1 ? "" : "s"} (names starting "Sample ") still exist. Remove or deactivate them before real work.`) : check("sample", "Sample data", "ok", "No sample customers found."),
    check("lock", "Screen lock", "ok", `The app locks after ${Math.round(idleLockMs() / 60000)} minutes without activity.`),
  ];

  const team: Check[] = [
    check("users", "Active logins", "info", `${users} active login${users === 1 ? "" : "s"}, ${activeSessions} signed-in session${activeSessions === 1 ? "" : "s"}.`),
    neverSignedIn > 0 ? check("never", "Logins never used", "info", `${neverSignedIn} active login${neverSignedIn === 1 ? " has" : "s have"} never signed in. Check that each person received their password, and switch off logins nobody needs.`) : check("never", "Logins never used", "ok", "Everyone with a login has signed in at least once."),
  ];

  const data: Check[] = [
    migrations?.[0] ? check("db", "Database", "ok", `Connected. ${Number(migrations[0].n)} database updates applied; latest: ${migrations[0].last}.`) : check("db", "Database", "ok", "Connected."),
    check("backup", "Backups", "info", "The app cannot check this. In Railway open the Postgres service > Backups, turn backups on, and try restoring one into a test database before you rely on it."),
  ];

  // Live checks of the outside services.
  const tracking = await trackingSnapshot().catch(() => null);
  const mode = process.env.TRACKING_PROVIDER || (prod ? "off" : "demo");
  let gps: Check;
  if (!tracking || tracking.source === "off") gps = check("gps", "GPS tracking", "info", "No GPS provider is connected. Live Tracking will show no positions. See the Live Tracking guide to connect Traccar.");
  else if (tracking.source === "demo") gps = check("gps", "GPS tracking", prod ? "warn" : "info", prod ? "Invented demo positions are on in production. Set TRACKING_PROVIDER to traccar or off." : "Demo positions are on (development only).");
  else if (tracking.error) gps = check("gps", "GPS tracking", "warn", `Connected as "${mode}" but positions could not be read. Check TRACKING_API_URL and TRACKING_API_KEY.`);
  else {
    const withPos = tracking.trucks.filter((t) => t.position);
    const newest = withPos.map((t) => Date.parse(t.position!.recordedAt)).sort((a, b) => b - a)[0];
    gps = !withPos.length
      ? check("gps", "GPS tracking", "warn", "Connected, but no truck is matched to a device. Put each device's Identifier in the truck's GPS tracker ID, or name the device with the plate number.")
      : check("gps", "GPS tracking", "ok", `${withPos.length} of ${tracking.trucks.length} trucks reporting. Latest reading ${Math.max(0, Math.round((Date.now() - newest) / 60000))} minutes ago.`);
  }

  const providerLabel = PROVIDERS[ai.provider].label;
  let aiCheck: Check;
  if (!Object.keys(aiKeys).length) aiCheck = check("ai", "AI Advisor", "info", "Not set up. An owner can add a model and key in Settings > AI Assistant.");
  else if (!aiSecretReady()) aiCheck = check("ai", "AI Advisor", "warn", "A key is saved but AI_KEY_SECRET is missing on the server, so the key cannot be read. Set AI_KEY_SECRET (the same value as before).");
  else if (!aiKeys[ai.provider]) aiCheck = check("ai", "AI Advisor", "warn", `The selected provider (${providerLabel}) has no saved key.`);
  else if (lastTest && !lastTest.ok) aiCheck = check("ai", "AI Advisor", "warn", `The last connection test for ${providerLabel} failed. Open Settings > AI Assistant and test again.`);
  else aiCheck = check("ai", "AI Advisor", "ok", `${providerLabel} is set up${lastTest ? "; the last connection test passed" : ""}.`);

  const groups: StatusGroup[] = [
    { title: "Security", checks: security },
    { title: "People", checks: team },
    { title: "Data", checks: data },
    { title: "Connected services", checks: [gps, aiCheck] },
  ];
  return { groups, warnings: groups.flatMap((g) => g.checks).filter((c) => c.status === "warn").length, build: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? null };
}
