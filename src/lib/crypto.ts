import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

interface RuntimeSecrets {
  APP_JWT_SECRET: string;
  DEV_JWT_SECRET: string;
  APP_ENCRYPTION_KEY: string;
}

const DATA_DIR = path.join(process.cwd(), "data");
const SECRETS_FILE = path.join(DATA_DIR, ".runtime-secrets.json");

let cachedSecrets: RuntimeSecrets | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getRuntimeSecrets(): RuntimeSecrets {
  if (cachedSecrets) return cachedSecrets;

  const envAppJwt = process.env.APP_JWT_SECRET?.trim();
  const envDevJwt = process.env.DEV_JWT_SECRET?.trim();
  const envEncKey = process.env.APP_ENCRYPTION_KEY?.trim();

  if (envAppJwt && envDevJwt && envEncKey) {
    cachedSecrets = {
      APP_JWT_SECRET: envAppJwt,
      DEV_JWT_SECRET: envDevJwt,
      APP_ENCRYPTION_KEY: envEncKey,
    };
    return cachedSecrets;
  }

  ensureDataDir();
  let fileSecrets: Partial<RuntimeSecrets> = {};
  if (fs.existsSync(SECRETS_FILE)) {
    try {
      fileSecrets = JSON.parse(fs.readFileSync(SECRETS_FILE, "utf8")) as Partial<RuntimeSecrets>;
    } catch {
      fileSecrets = {};
    }
  }

  const resolved: RuntimeSecrets = {
    APP_JWT_SECRET:
      envAppJwt || fileSecrets.APP_JWT_SECRET || crypto.randomBytes(32).toString("hex"),
    DEV_JWT_SECRET:
      envDevJwt || fileSecrets.DEV_JWT_SECRET || crypto.randomBytes(32).toString("hex"),
    APP_ENCRYPTION_KEY:
      envEncKey || fileSecrets.APP_ENCRYPTION_KEY || crypto.randomBytes(32).toString("hex"),
  };

  if (
    fileSecrets.APP_JWT_SECRET !== resolved.APP_JWT_SECRET ||
    fileSecrets.DEV_JWT_SECRET !== resolved.DEV_JWT_SECRET ||
    fileSecrets.APP_ENCRYPTION_KEY !== resolved.APP_ENCRYPTION_KEY
  ) {
    fs.writeFileSync(SECRETS_FILE, JSON.stringify(resolved, null, 2), { mode: 0o600 });
  }

  cachedSecrets = resolved;
  return resolved;
}

export function getAppJwtSecret(): Uint8Array {
  return new TextEncoder().encode(getRuntimeSecrets().APP_JWT_SECRET);
}

export function getDevJwtSecret(): Uint8Array {
  return new TextEncoder().encode(getRuntimeSecrets().DEV_JWT_SECRET);
}

function getAesKey(): Buffer {
  const raw = getRuntimeSecrets().APP_ENCRYPTION_KEY;
  return crypto.createHash("sha256").update(raw).digest();
}

/**
 * Encrypts a UTF-8 string using AES-256-GCM with a random 12-byte IV.
 */
export function encryptSecret(plaintext: string): string {
  const key = getAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("base64")}.${authTag.toString("base64")}.${encrypted.toString("base64")}`;
}

/**
 * Decrypts a payload previously encrypted by `encryptSecret`.
 */
export function decryptSecret(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted payload format");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = getAesKey();
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(tagB64, "base64");
  const encrypted = Buffer.from(dataB64, "base64");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString("utf8");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function generateRandomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}
