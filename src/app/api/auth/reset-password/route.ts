import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { hashPassword, logUserActivity } from "@/lib/auth";
import { hashToken } from "@/lib/crypto";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { dbQuery, withTransaction } from "@/lib/db/pool";
import { AppError, handleApiError } from "@/lib/errors";
import { passwordPolicySchema } from "@/lib/validation";

const resetSchema = z.object({
  token: z.string().trim().min(16, "Invalid reset token"),
  newPassword: passwordPolicySchema,
});

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const body = await request.json();
    const parsed = resetSchema.parse(body);

    const tokenHash = hashToken(parsed.token);
    const rows = await dbQuery<RowDataPacket[]>(
      `SELECT prt.id, prt.user_id, prt.expires_at, prt.used_at, u.username, u.status, u.is_deleted
       FROM password_reset_tokens prt
       INNER JOIN users u ON u.id = prt.user_id
       WHERE prt.token_hash = ?
       LIMIT 1`,
      [tokenHash]
    );

    const record = rows[0];
    if (!record) {
      throw new AppError("Reset token is invalid.", 400, "INVALID_RESET_TOKEN");
    }
    if (record.used_at) {
      throw new AppError("Reset token has already been used.", 400, "TOKEN_ALREADY_USED");
    }
    if (record.is_deleted || record.status !== "ACTIVE") {
      throw new AppError("Account is inactive or unavailable.", 403, "ACCOUNT_INACTIVE");
    }
    if (new Date(String(record.expires_at).replace(" ", "T")).getTime() < Date.now()) {
      throw new AppError("Reset token has expired.", 400, "TOKEN_EXPIRED");
    }

    const newHash = await hashPassword(parsed.newPassword);

    await withTransaction(async (conn) => {
      await conn.execute(`UPDATE users SET password_hash = ? WHERE id = ?`, [
        newHash,
        record.user_id,
      ]);
      await conn.execute(`UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?`, [
        record.id,
      ]);
    });

    await logUserActivity({
      userId: Number(record.user_id),
      action: "PASSWORD_RESET_COMPLETED",
      entityType: "user",
      entityId: Number(record.user_id),
      description: `Password reset completed for '${record.username}'.`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({
      success: true,
      message: "Password has been reset. You may now sign in with your new password.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
