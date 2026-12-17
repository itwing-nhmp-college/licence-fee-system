import type { NextRequest } from "next/server";
import { AppError } from "./errors";

/**
 * Validates that state-changing requests originate from the same host (CSRF mitigation).
 */
export function assertSameOrigin(request: NextRequest): void {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return;
  }

  const origin = request.headers.get("origin");
  const host = request.headers.get("host");

  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost !== host) {
        throw new AppError("Cross-origin state-changing request rejected.", 403, "CSRF_ORIGIN_MISMATCH");
      }
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError("Invalid request origin header.", 403, "CSRF_INVALID_ORIGIN");
    }
  }
}

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim().slice(0, 64);
  }
  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim().slice(0, 64);
  return "127.0.0.1";
}
