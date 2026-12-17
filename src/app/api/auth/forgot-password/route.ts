import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { logUserActivity } from "@/lib/auth";
import { generateRandomToken, hashToken } from "@/lib/crypto";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { dbExecute, dbQuery } from "@/lib/db/pool";
import { handleApiError } from "@/lib/errors";

const forgotSchema = z.object({
  identifier: z.string().trim().min(2, "Username or email is required").max(120),
});

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await request.json();
    const parsed = forgotSchema.parse(body);

    const rows = await dbQuery<RowDataPacket[]>(
      `SELECT id, username, email, status
       FROM users
       WHERE (username = ? OR email = ?) AND is_deleted = 0
       LIMIT 1`,
      [parsed.identifier, parsed.identifier]
    );

    const user = rows[0];
    if (user && user.status === "ACTIVE") {
      const rawToken = generateRandomToken(24);
      const tokenHash = hashToken(rawToken);
      await dbExecute(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
         VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))`,
        [user.id, tokenHash]
      );

      await logUserActivity({
        userId: Number(user.id),
        action: "PASSWORD_RESET_REQUESTED",
        entityType: "user",
        entityId: Number(user.id),
        description: `Password reset token generated for '${user.username}'.`,
        ipAddress: getClientIp(request),
      });

      if (process.env.NODE_ENV !== "production") {
        console.info(
          `[PASSWORD_RESET] Reset link for ${user.username}: /reset-password?token=${rawToken}`
        );
      }
    }

    return NextResponse.json({
      success: true,
      message:
        "If an active account matches that username or email, a password reset token has been generated (valid for 30 minutes). Contact your administrator if email delivery is not configured.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
