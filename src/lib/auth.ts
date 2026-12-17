import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { RowDataPacket } from "mysql2/promise";
import { generateRandomToken, getAppJwtSecret, getDevJwtSecret } from "./crypto";
import { findDeveloperById } from "./config-vault";
import { dbExecute, dbQuery } from "./db/pool";
import { AppError } from "./errors";
import type {
  AuthenticatedDeveloper,
  AuthenticatedUser,
  PermissionCode,
  UserRoleName,
  UserStatus,
} from "./types";

export const USER_SESSION_COOKIE = "lf_user_session";
export const DEV_SESSION_COOKIE = "lf_dev_session";

const BCRYPT_ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createUserSessionToken(params: {
  userId: number;
  username: string;
  rememberMe: boolean;
}): Promise<{ token: string; jti: string; maxAgeSeconds: number }> {
  const jti = generateRandomToken(16);
  const maxAgeSeconds = params.rememberMe ? 60 * 60 * 24 * 30 : 60 * 60 * 8;

  const token = await new SignJWT({
    sub: String(params.userId),
    username: params.username,
    jti,
    type: "user",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setAudience("user")
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(getAppJwtSecret());

  return { token, jti, maxAgeSeconds };
}

export async function createDeveloperSessionToken(params: {
  developerId: string;
  username: string;
}): Promise<{ token: string; jti: string; maxAgeSeconds: number }> {
  const jti = generateRandomToken(16);
  const maxAgeSeconds = 60 * 60 * 4;

  const token = await new SignJWT({
    sub: params.developerId,
    username: params.username,
    jti,
    type: "developer",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setAudience("developer")
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(getDevJwtSecret());

  return { token, jti, maxAgeSeconds };
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(USER_SESSION_COOKIE)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getAppJwtSecret(), {
      audience: "user",
    });

    const userId = Number(payload.sub);
    const jti = String(payload.jti || "");
    if (!Number.isInteger(userId) || userId <= 0 || !jti) {
      return null;
    }

    // Verify user is still active, non-deleted, and session has not been logged out
    const rows = await dbQuery<RowDataPacket[]>(
      `SELECT u.id, u.username, u.full_name, u.email, u.phone_number, u.role_id, u.status,
              r.name AS role_name, r.slug AS role_slug
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       WHERE u.id = ? AND u.is_deleted = 0
       LIMIT 1`,
      [userId]
    );

    const userRow = rows[0];
    if (!userRow || userRow.status !== "ACTIVE") {
      return null;
    }

    const sessionRows = await dbQuery<RowDataPacket[]>(
      `SELECT id, logout_at FROM login_history WHERE session_jti = ? AND user_id = ? LIMIT 1`,
      [jti, userId]
    );
    if (sessionRows[0]?.logout_at) {
      return null;
    }

    const permRows = await dbQuery<RowDataPacket[]>(
      `SELECT p.code
       FROM role_permissions rp
       INNER JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = ?`,
      [userRow.role_id]
    );

    return {
      id: Number(userRow.id),
      username: String(userRow.username),
      fullName: String(userRow.full_name),
      email: String(userRow.email),
      phoneNumber: userRow.phone_number ? String(userRow.phone_number) : null,
      roleId: Number(userRow.role_id),
      roleName: String(userRow.role_name) as UserRoleName,
      roleSlug: String(userRow.role_slug),
      permissions: permRows.map((p) => String(p.code) as PermissionCode),
      status: String(userRow.status) as UserStatus,
      sessionJti: jti,
    };
  } catch {
    return null;
  }
}

export async function requireUser(
  requiredPermission?: PermissionCode | PermissionCode[]
): Promise<AuthenticatedUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new AppError("Authentication required. Please sign in.", 401, "UNAUTHORIZED");
  }

  if (requiredPermission) {
    const needed = Array.isArray(requiredPermission) ? requiredPermission : [requiredPermission];
    const hasAny = needed.some((perm) => user.permissions.includes(perm));
    if (!hasAny) {
      throw new AppError(
        "You do not have permission to perform this action.",
        403,
        "FORBIDDEN"
      );
    }
  }

  return user;
}

export async function getCurrentDeveloper(): Promise<AuthenticatedDeveloper | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(DEV_SESSION_COOKIE)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getDevJwtSecret(), {
      audience: "developer",
    });

    const devId = String(payload.sub || "");
    const jti = String(payload.jti || "");
    if (!devId || !jti) return null;

    const dev = findDeveloperById(devId);
    if (!dev || !dev.isActive) return null;

    return {
      id: dev.id,
      username: dev.username,
      fullName: dev.fullName,
      email: dev.email,
      sessionJti: jti,
    };
  } catch {
    return null;
  }
}

export async function requireDeveloper(): Promise<AuthenticatedDeveloper> {
  const dev = await getCurrentDeveloper();
  if (!dev) {
    throw new AppError("Developer authentication required.", 401, "DEV_UNAUTHORIZED");
  }
  return dev;
}

export async function logUserActivity(params: {
  userId: number | null;
  actorType?: "USER" | "DEVELOPER" | "SYSTEM";
  action: string;
  entityType?: string;
  entityId?: string | number;
  description: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}): Promise<void> {
  try {
    await dbExecute(
      `INSERT INTO user_activity_logs
        (user_id, actor_type, action, entity_type, entity_id, description, metadata, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        params.userId,
        params.actorType ?? "USER",
        params.action,
        params.entityType ?? null,
        params.entityId !== undefined ? String(params.entityId) : null,
        params.description,
        params.metadata ? JSON.stringify(params.metadata) : null,
        params.ipAddress ?? null,
      ]
    );
  } catch (err) {
    console.error("[ACTIVITY_LOG_ERROR]", err);
  }
}

export function setCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}
