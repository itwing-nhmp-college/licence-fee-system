import { NextRequest, NextResponse } from "next/server";
import {
  createDeveloperSessionToken,
  DEV_SESSION_COOKIE,
  setCookieOptions,
  verifyPassword,
} from "@/lib/auth";
import {
  findDeveloperByUsername,
  hasAnyDeveloperAccount,
  recordDeveloperLogin,
} from "@/lib/config-vault";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { AppError, handleApiError } from "@/lib/errors";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
} from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    if (!hasAnyDeveloperAccount()) {
      throw new AppError(
        "No developer account exists yet. Complete initial developer bootstrap first.",
        400,
        "BOOTSTRAP_REQUIRED"
      );
    }

    const body = await request.json();
    const parsed = loginSchema.parse(body);
    const ip = getClientIp(request);
    const rateKey = `dev:${ip}:${parsed.username.toLowerCase()}`;

    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      throw new AppError(
        `Too many failed developer login attempts. Retry in ${rate.retryAfterSeconds} seconds.`,
        429,
        "RATE_LIMITED"
      );
    }

    const dev = findDeveloperByUsername(parsed.username);
    if (!dev || !dev.isActive) {
      recordFailedLoginAttempt(rateKey);
      throw new AppError("Invalid developer credentials.", 401, "INVALID_CREDENTIALS");
    }

    const ok = await verifyPassword(parsed.password, dev.passwordHash);
    if (!ok) {
      recordFailedLoginAttempt(rateKey);
      throw new AppError("Invalid developer credentials.", 401, "INVALID_CREDENTIALS");
    }

    clearLoginRateLimit(rateKey);
    recordDeveloperLogin(dev.id);

    const session = await createDeveloperSessionToken({
      developerId: dev.id,
      username: dev.username,
    });

    const response = NextResponse.json({
      success: true,
      data: {
        developer: {
          id: dev.id,
          username: dev.username,
          fullName: dev.fullName,
          email: dev.email,
        },
      },
    });

    response.cookies.set(DEV_SESSION_COOKIE, session.token, setCookieOptions(session.maxAgeSeconds));
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
