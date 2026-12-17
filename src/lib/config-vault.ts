import fs from "node:fs";
import path from "node:path";
import { decryptSecret, encryptSecret, generateRandomToken } from "./crypto";
import type { SafeDbConfig, SafeGoogleDriveConfig } from "./types";
import { extractGoogleDriveFolderId } from "./validation";

export interface StoredDeveloperAccount {
  id: string;
  username: string;
  passwordHash: string;
  fullName: string;
  email: string | null;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredDbConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  encryptedPassword: string;
  lastTestedAt: string | null;
  lastTestStatus: "SUCCESS" | "FAILED" | "UNTESTED";
  lastTestMessage: string | null;
  updatedAt: string;
}

export interface StoredGoogleDriveConfig {
  folderUrlOrId: string;
  folderId: string;
  folderName: string | null;
  clientId: string;
  encryptedClientSecret: string;
  encryptedRefreshToken: string;
  connectedEmail: string | null;
  dailyEnabled: boolean;
  dailyTime: string;
  retentionCount: number;
  mysqldumpPath: string | null;
  lastBackupAt: string | null;
  lastBackupDate: string | null;
  lastBackupStatus: "SUCCESS" | "FAILED" | "NEVER";
  lastBackupMessage: string | null;
  updatedAt: string;
}

interface EncryptedVaultFile {
  version: 1;
  payload: string;
}

interface DecryptedVaultData {
  developers: StoredDeveloperAccount[];
  dbConfig: StoredDbConfig | null;
  gdriveConfig?: StoredGoogleDriveConfig | null;
}

const DATA_DIR = path.join(process.cwd(), "data");
const VAULT_FILE = path.join(DATA_DIR, "app-config.enc.json");

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readVault(): DecryptedVaultData {
  ensureDataDir();
  if (!fs.existsSync(VAULT_FILE)) {
    return { developers: [], dbConfig: null };
  }
  try {
    const raw = fs.readFileSync(VAULT_FILE, "utf8");
    const parsed = JSON.parse(raw) as EncryptedVaultFile;
    if (!parsed.payload) {
      return { developers: [], dbConfig: null };
    }
    const decrypted = decryptSecret(parsed.payload);
    const data = JSON.parse(decrypted) as Partial<DecryptedVaultData>;
    return {
      developers: Array.isArray(data.developers) ? data.developers : [],
      dbConfig: data.dbConfig ?? null,
      gdriveConfig: data.gdriveConfig ?? null,
    };
  } catch (err) {
    console.error("[VAULT_READ_ERROR]", err);
    return { developers: [], dbConfig: null, gdriveConfig: null };
  }
}

function writeVault(data: DecryptedVaultData): void {
  ensureDataDir();
  const encryptedPayload = encryptSecret(JSON.stringify(data));
  const envelope: EncryptedVaultFile = {
    version: 1,
    payload: encryptedPayload,
  };
  fs.writeFileSync(VAULT_FILE, JSON.stringify(envelope, null, 2), { mode: 0o600 });
}

export function hasAnyDeveloperAccount(): boolean {
  const vault = readVault();
  return vault.developers.length > 0;
}

export function findDeveloperByUsername(username: string): StoredDeveloperAccount | null {
  const vault = readVault();
  const normalized = username.trim().toLowerCase();
  return (
    vault.developers.find(
      (dev) => dev.username.toLowerCase() === normalized && dev.isActive
    ) ?? null
  );
}

export function findDeveloperById(id: string): StoredDeveloperAccount | null {
  const vault = readVault();
  return vault.developers.find((dev) => dev.id === id && dev.isActive) ?? null;
}

export function createDeveloperAccount(input: {
  username: string;
  passwordHash: string;
  fullName: string;
  email?: string | null;
}): StoredDeveloperAccount {
  const vault = readVault();
  const exists = vault.developers.some(
    (d) => d.username.toLowerCase() === input.username.trim().toLowerCase()
  );
  if (exists) {
    throw new Error("A developer account with this username already exists.");
  }
  const now = new Date().toISOString();
  const account: StoredDeveloperAccount = {
    id: `dev_${generateRandomToken(8)}`,
    username: input.username.trim(),
    passwordHash: input.passwordHash,
    fullName: input.fullName.trim(),
    email: input.email?.trim() || null,
    isActive: true,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };
  vault.developers.push(account);
  writeVault(vault);
  return account;
}

export function recordDeveloperLogin(developerId: string): void {
  const vault = readVault();
  const dev = vault.developers.find((d) => d.id === developerId);
  if (dev) {
    dev.lastLoginAt = new Date().toISOString();
    dev.updatedAt = dev.lastLoginAt;
    writeVault(vault);
  }
}

export function getResolvedDbConnectionParams(): {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  source: "vault" | "env" | "unconfigured";
} {
  const vault = readVault();
  if (vault.dbConfig) {
    return {
      host: vault.dbConfig.host,
      port: vault.dbConfig.port,
      database: vault.dbConfig.database,
      user: vault.dbConfig.user,
      password: vault.dbConfig.encryptedPassword
        ? decryptSecret(vault.dbConfig.encryptedPassword)
        : "",
      source: "vault",
    };
  }

  const envHost = process.env.MYSQL_HOST?.trim();
  const envDb = process.env.MYSQL_DATABASE?.trim();
  const envUser = process.env.MYSQL_USER?.trim();

  if (envHost && envDb && envUser) {
    return {
      host: envHost,
      port: Number(process.env.MYSQL_PORT || 3306),
      database: envDb,
      user: envUser,
      password: process.env.MYSQL_PASSWORD || "",
      source: "env",
    };
  }

  return {
    host: "127.0.0.1",
    port: 3306,
    database: "licence_fee_db",
    user: "root",
    password: "",
    source: "unconfigured",
  };
}

export function getSafeDbConfig(): SafeDbConfig {
  const vault = readVault();
  if (vault.dbConfig) {
    return {
      host: vault.dbConfig.host,
      port: vault.dbConfig.port,
      database: vault.dbConfig.database,
      user: vault.dbConfig.user,
      hasPassword: Boolean(vault.dbConfig.encryptedPassword),
      configured: true,
      lastTestedAt: vault.dbConfig.lastTestedAt,
      lastTestStatus: vault.dbConfig.lastTestStatus,
      lastTestMessage: vault.dbConfig.lastTestMessage,
      updatedAt: vault.dbConfig.updatedAt,
    };
  }

  const envHost = process.env.MYSQL_HOST?.trim();
  const envDb = process.env.MYSQL_DATABASE?.trim();
  const envUser = process.env.MYSQL_USER?.trim();
  if (envHost && envDb && envUser) {
    return {
      host: envHost,
      port: Number(process.env.MYSQL_PORT || 3306),
      database: envDb,
      user: envUser,
      hasPassword: Boolean(process.env.MYSQL_PASSWORD),
      configured: true,
      lastTestedAt: null,
      lastTestStatus: "UNTESTED",
      lastTestMessage: "Loaded from environment variables",
      updatedAt: null,
    };
  }

  return {
    host: "127.0.0.1",
    port: 3306,
    database: "licence_fee_db",
    user: "root",
    hasPassword: false,
    configured: false,
    lastTestedAt: null,
    lastTestStatus: "UNTESTED",
    lastTestMessage: null,
    updatedAt: null,
  };
}

export function saveDbConfigToVault(input: {
  host: string;
  port: number;
  database: string;
  user: string;
  password?: string;
  keepExistingPassword?: boolean;
  lastTestedAt?: string | null;
  lastTestStatus?: "SUCCESS" | "FAILED" | "UNTESTED";
  lastTestMessage?: string | null;
}): { safeConfig: SafeDbConfig; encryptedPassword: string } {
  const vault = readVault();
  let encryptedPassword = "";

  if (input.keepExistingPassword && vault.dbConfig?.encryptedPassword) {
    encryptedPassword = vault.dbConfig.encryptedPassword;
  } else if (input.password && input.password.length > 0) {
    encryptedPassword = encryptSecret(input.password);
  } else if (input.keepExistingPassword && process.env.MYSQL_PASSWORD) {
    encryptedPassword = encryptSecret(process.env.MYSQL_PASSWORD);
  }

  const now = new Date().toISOString();
  vault.dbConfig = {
    host: input.host.trim(),
    port: input.port,
    database: input.database.trim(),
    user: input.user.trim(),
    encryptedPassword,
    lastTestedAt: input.lastTestedAt ?? vault.dbConfig?.lastTestedAt ?? null,
    lastTestStatus: input.lastTestStatus ?? vault.dbConfig?.lastTestStatus ?? "UNTESTED",
    lastTestMessage: input.lastTestMessage ?? vault.dbConfig?.lastTestMessage ?? null,
    updatedAt: now,
  };
  writeVault(vault);
  return {
    safeConfig: getSafeDbConfig(),
    encryptedPassword,
  };
}

export function updateDbTestStatusInVault(
  status: "SUCCESS" | "FAILED",
  message: string
): void {
  const vault = readVault();
  if (!vault.dbConfig) return;
  vault.dbConfig.lastTestedAt = new Date().toISOString();
  vault.dbConfig.lastTestStatus = status;
  vault.dbConfig.lastTestMessage = message;
  writeVault(vault);
}

export function getStoredEncryptedPassword(): string {
  const vault = readVault();
  return vault.dbConfig?.encryptedPassword || "";
}

export function listAllDevelopersForSync(): StoredDeveloperAccount[] {
  return readVault().developers;
}

export function getSafeGoogleDriveConfig(): SafeGoogleDriveConfig {
  const cfg = readVault().gdriveConfig;
  if (!cfg) {
    return {
      configured: false,
      connected: false,
      folderUrlOrId: "",
      folderId: "",
      folderName: null,
      clientId: "",
      hasClientSecret: false,
      hasRefreshToken: false,
      connectedEmail: null,
      dailyEnabled: false,
      dailyTime: "02:00",
      retentionCount: 30,
      mysqldumpPath: null,
      lastBackupAt: null,
      lastBackupStatus: "NEVER",
      lastBackupMessage: null,
      updatedAt: null,
    };
  }

  return {
    configured: Boolean(cfg.folderId && cfg.clientId && cfg.encryptedClientSecret),
    connected: Boolean(cfg.encryptedRefreshToken),
    folderUrlOrId: cfg.folderUrlOrId,
    folderId: cfg.folderId,
    folderName: cfg.folderName,
    clientId: cfg.clientId,
    hasClientSecret: Boolean(cfg.encryptedClientSecret),
    hasRefreshToken: Boolean(cfg.encryptedRefreshToken),
    connectedEmail: cfg.connectedEmail,
    dailyEnabled: cfg.dailyEnabled,
    dailyTime: cfg.dailyTime,
    retentionCount: cfg.retentionCount,
    mysqldumpPath: cfg.mysqldumpPath,
    lastBackupAt: cfg.lastBackupAt,
    lastBackupStatus: cfg.lastBackupStatus,
    lastBackupMessage: cfg.lastBackupMessage,
    updatedAt: cfg.updatedAt,
  };
}

export function getResolvedGoogleDriveSecrets(): {
  folderUrlOrId: string;
  folderId: string;
  folderName: string | null;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  connectedEmail: string | null;
  dailyEnabled: boolean;
  dailyTime: string;
  retentionCount: number;
  mysqldumpPath: string | null;
  lastBackupDate: string | null;
} | null {
  const cfg = readVault().gdriveConfig;
  if (!cfg) return null;
  return {
    folderUrlOrId: cfg.folderUrlOrId,
    folderId: cfg.folderId,
    folderName: cfg.folderName,
    clientId: cfg.clientId,
    clientSecret: cfg.encryptedClientSecret ? decryptSecret(cfg.encryptedClientSecret) : "",
    refreshToken: cfg.encryptedRefreshToken ? decryptSecret(cfg.encryptedRefreshToken) : "",
    connectedEmail: cfg.connectedEmail,
    dailyEnabled: cfg.dailyEnabled,
    dailyTime: cfg.dailyTime,
    retentionCount: cfg.retentionCount,
    mysqldumpPath: cfg.mysqldumpPath,
    lastBackupDate: cfg.lastBackupDate,
  };
}

export function saveGoogleDriveConfigToVault(input: {
  folderUrlOrId: string;
  clientId: string;
  clientSecret?: string;
  keepExistingClientSecret?: boolean;
  dailyEnabled: boolean;
  dailyTime: string;
  retentionCount: number;
  mysqldumpPath?: string | null;
}): SafeGoogleDriveConfig {
  const folderId = extractGoogleDriveFolderId(input.folderUrlOrId);
  if (!folderId) {
    throw new Error("Invalid Google Drive folder URL or Folder ID.");
  }

  const vault = readVault();
  const prev = vault.gdriveConfig;

  let encryptedClientSecret = "";
  if (input.keepExistingClientSecret && prev?.encryptedClientSecret) {
    encryptedClientSecret = prev.encryptedClientSecret;
  } else if (input.clientSecret && input.clientSecret.trim().length > 0) {
    encryptedClientSecret = encryptSecret(input.clientSecret.trim());
  }

  if (!encryptedClientSecret) {
    throw new Error("Google OAuth Client Secret is required.");
  }

  // If clientId or clientSecret changed, invalidate old refresh token so user reconnects cleanly
  const clientChanged =
    prev &&
    (prev.clientId !== input.clientId.trim() ||
      (!input.keepExistingClientSecret && Boolean(input.clientSecret?.trim())));

  const now = new Date().toISOString();
  vault.gdriveConfig = {
    folderUrlOrId: input.folderUrlOrId.trim(),
    folderId,
    folderName: prev && prev.folderId === folderId ? prev.folderName : null,
    clientId: input.clientId.trim(),
    encryptedClientSecret,
    encryptedRefreshToken: clientChanged ? "" : prev?.encryptedRefreshToken || "",
    connectedEmail: clientChanged ? null : prev?.connectedEmail || null,
    dailyEnabled: input.dailyEnabled,
    dailyTime: input.dailyTime,
    retentionCount: input.retentionCount,
    mysqldumpPath: input.mysqldumpPath?.trim() || null,
    lastBackupAt: prev?.lastBackupAt || null,
    lastBackupDate: prev?.lastBackupDate || null,
    lastBackupStatus: prev?.lastBackupStatus || "NEVER",
    lastBackupMessage: prev?.lastBackupMessage || null,
    updatedAt: now,
  };

  writeVault(vault);
  return getSafeGoogleDriveConfig();
}

export function saveGoogleDriveTokensInVault(input: {
  refreshToken: string;
  connectedEmail: string | null;
  folderName?: string | null;
}): SafeGoogleDriveConfig {
  const vault = readVault();
  if (!vault.gdriveConfig) {
    throw new Error("Save Google Drive configuration before connecting.");
  }
  vault.gdriveConfig.encryptedRefreshToken = encryptSecret(input.refreshToken);
  vault.gdriveConfig.connectedEmail = input.connectedEmail;
  if (input.folderName !== undefined) {
    vault.gdriveConfig.folderName = input.folderName;
  }
  vault.gdriveConfig.updatedAt = new Date().toISOString();
  writeVault(vault);
  return getSafeGoogleDriveConfig();
}

export function updateGoogleDriveFolderMetadataInVault(input: {
  folderUrlOrId?: string;
  folderId?: string;
  folderName: string | null;
}): void {
  const vault = readVault();
  if (!vault.gdriveConfig) return;
  if (input.folderUrlOrId) vault.gdriveConfig.folderUrlOrId = input.folderUrlOrId;
  if (input.folderId) vault.gdriveConfig.folderId = input.folderId;
  vault.gdriveConfig.folderName = input.folderName;
  vault.gdriveConfig.updatedAt = new Date().toISOString();
  writeVault(vault);
}

export function disconnectGoogleDriveInVault(): SafeGoogleDriveConfig {
  const vault = readVault();
  if (vault.gdriveConfig) {
    vault.gdriveConfig.encryptedRefreshToken = "";
    vault.gdriveConfig.connectedEmail = null;
    vault.gdriveConfig.updatedAt = new Date().toISOString();
    writeVault(vault);
  }
  return getSafeGoogleDriveConfig();
}

export function recordGoogleDriveBackupRunInVault(input: {
  status: "SUCCESS" | "FAILED";
  message: string;
  backupDate?: string;
}): void {
  const vault = readVault();
  if (!vault.gdriveConfig) return;
  vault.gdriveConfig.lastBackupAt = new Date().toISOString();
  if (input.backupDate && input.status === "SUCCESS") {
    vault.gdriveConfig.lastBackupDate = input.backupDate;
  }
  vault.gdriveConfig.lastBackupStatus = input.status;
  vault.gdriveConfig.lastBackupMessage = input.message.slice(0, 500);
  writeVault(vault);
}
