import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

/**
 * API keys are stored encrypted (AES-256-GCM). The key to unlock them is AI_KEY_SECRET, a long random
 * text kept in the server's environment (Railway Variables), never in the database or the code.
 */
const SALT = "kontena-desk-ai-key-v1";

export function aiSecretReady(): boolean {
  return (process.env.AI_KEY_SECRET ?? "").length >= 32;
}

function secretKey(): Buffer {
  const secret = process.env.AI_KEY_SECRET ?? "";
  if (secret.length < 32) throw new Error("AI_KEY_SECRET is missing or shorter than 32 characters.");
  return scryptSync(secret, SALT, 32);
}

export function encryptKey(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secretKey(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), body.toString("base64")].join(":");
}

/** Returns null if the value cannot be unlocked (for example the secret was changed). */
export function decryptKey(stored: string): string | null {
  try {
    const [v, iv, tag, body] = stored.split(":");
    if (v !== "v1") return null;
    const d = createDecipheriv("aes-256-gcm", secretKey(), Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(body, "base64")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
