import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import {
  createUserSessionToken,
  logUserActivity,
  setCookieOptions,
  USER_SESSION_COOKIE,
  verifyPassword,
} from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { dbExecute, dbQuery } from "@/lib/db/pool";
import { AppError, handleApiError } from "@/lib/errors";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
} from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validation";

async function recordLoginHistory(params: {
  userId: number | null;
  usernameAttempted: string;
  status: "SUCCESS" | "FAILED" | "LOCKED" | "INACTIVE";
  failureReason?: string;
  ipAddress: string;
  userAgent: string;
  sessionJti?: string;
}) {
  try {
    await dbExecute(
      `INSERT INTO login_history
        (user_id, actor_type, username_attempted, status, failure_reason, ip_address, user_agent, session_jti, login_at)
       VALUES (?, 'USER', ?, ?, ?, ?, ?, ?, NOW())`,
      [
        params.userId,
        params.usernameAttempted.slice(0, 100),
        params.status,
        params.failureReason?.slice(0, 255) || null,
        params.ipAddress,
        params.userAgent.slice(0, 255),
        params.sessionJti || null,
      ]
    );
  } catch (err) {
    console.error("[LOGIN_HISTORY_ERROR]", err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);

    const body = await request.json();
    const parsed = loginSchema.parse(body);
    const ip = getClientIp(request);
    const userAgent = request.headers.get("user-agent") || "Unknown";
    const rateKey = `user:${ip}:${parsed.username.toLowerCase()}`;

    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      await recordLoginHistory({
        userId: null,
        usernameAttempted: parsed.username,
        status: "LOCKED",
        failureReason: "Rate limit exceeded",
        ipAddress: ip,
        userAgent,
      });
      throw new AppError(
        `Too many login attempts. Please try again in ${rate.retryAfterSeconds} seconds.`,
        429,
        "RATE_LIMITED"
      );
    }

    const rows = await dbQuery<RowDataPacket[]>(
      `SELECT u.id, u.full_name, u.username, u.password_hash, u.email, u.phone_number,
              u.role_id, u.status, u.is_deleted, r.name AS role_name, r.slug AS role_slug
       FROM users u
       INNER JOIN roles r ON r.id = u.role_id
       WHERE u.username = ? AND u.is_deleted = 0
       LIMIT 1`,
      [parsed.username]
    );

    const user = rows[0];
    if (!user) {
      recordFailedLoginAttempt(rateKey);
      await recordLoginHistory({
        userId: null,
        usernameAttempted: parsed.username,
        status: "FAILED",
        failureReason: "Unknown username",
        ipAddress: ip,
        userAgent,
      });
      throw new AppError("Invalid username or password.", 401, "INVALID_CREDENTIALS");
    }

    if (user.status !== "ACTIVE") {
      await recordLoginHistory({
        userId: Number(user.id),
        usernameAttempted: parsed.username,
        status: "INACTIVE",
        failureReason: "Account is deactivated",
        ipAddress: ip,
        userAgent,
      });
      throw new AppError(
        "Your account has been deactivated. Please contact an administrator.",
        403,
        "ACCOUNT_INACTIVE"
      );
    }

    const passwordValid = await verifyPassword(parsed.password, String(user.password_hash));
    if (!passwordValid) {
      const failState = recordFailedLoginAttempt(rateKey);
      await recordLoginHistory({
        userId: Number(user.id),
        usernameAttempted: parsed.username,
        status: failState.locked ? "LOCKED" : "FAILED",
        failureReason: failState.locked ? "Exceeded max attempts" : "Incorrect password",
        ipAddress: ip,
        userAgent,
      });
      throw new AppError("Invalid username or password.", 401, "INVALID_CREDENTIALS");
    }

    clearLoginRateLimit(rateKey);

    const session = await createUserSessionToken({
      userId: Number(user.id),
      username: String(user.username),
      rememberMe: Boolean(parsed.rememberMe),
    });

    await dbExecute(`UPDATE users SET last_login_at = NOW() WHERE id = ?`, [user.id]);

    await recordLoginHistory({
      userId: Number(user.id),
      usernameAttempted: String(user.username),
      status: "SUCCESS",
      ipAddress: ip,
      userAgent,
      sessionJti: session.jti,
    });

    await logUserActivity({
      userId: Number(user.id),
      action: "LOGIN",
      entityType: "session",
      entityId: session.jti,
      description: `User '${user.username}' signed in.`,
      ipAddress: ip,
    });

    const permRows = await dbQuery<RowDataPacket[]>(
      `SELECT p.code
       FROM role_permissions rp
       INNER JOIN permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = ?`,
      [user.role_id]
    );

    const response = NextResponse.json({
      success: true,
      data: {
        user: {
          id: Number(user.id),
          username: String(user.username),
          fullName: String(user.full_name),
          email: String(user.email),
          phoneNumber: user.phone_number ? String(user.phone_number) : null,
          roleId: Number(user.role_id),
          roleName: String(user.role_name),
          roleSlug: String(user.role_slug),
          permissions: permRows.map((p) => String(p.code)),
        },
      },
    });

    response.cookies.set(USER_SESSION_COOKIE, session.token, setCookieOptions(session.maxAgeSeconds));
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
