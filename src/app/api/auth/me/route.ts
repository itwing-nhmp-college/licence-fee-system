import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { hashPassword, logUserActivity, requireUser, verifyPassword } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { dbExecute, dbQuery } from "@/lib/db/pool";
import { AppError, handleApiError } from "@/lib/errors";
import { passwordPolicySchema } from "@/lib/validation";

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(120),
  phoneNumber: z.string().trim().max(30).optional().nullable(),
  currentPassword: z.string().optional(),
  newPassword: passwordPolicySchema.optional(),
});

export async function GET() {
  try {
    const user = await requireUser();
    const settingRows = await dbQuery<RowDataPacket[]>(
      "SELECT setting_key, setting_value FROM system_settings"
    );
    const settings: Record<string, string> = {};
    for (const row of settingRows) {
      settings[String(row.setting_key)] = String(row.setting_value);
    }

    const activityRows = await dbQuery<RowDataPacket[]>(
      `SELECT id, action, entity_type, entity_id, description, ip_address, created_at
       FROM user_activity_logs
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 15`,
      [user.id]
    );

    return NextResponse.json({
      success: true,
      data: {
        user,
        settings,
        recentActivity: activityRows,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await requireUser();
    const body = await request.json();
    const parsed = updateProfileSchema.parse(body);

    if (parsed.newPassword) {
      if (!parsed.currentPassword) {
        throw new AppError("Current password is required to set a new password.", 400);
      }
      const rows = await dbQuery<RowDataPacket[]>(
        "SELECT password_hash FROM users WHERE id = ? LIMIT 1",
        [user.id]
      );
      const valid = await verifyPassword(
        parsed.currentPassword,
        String(rows[0]?.password_hash || "")
      );
      if (!valid) {
        throw new AppError("Current password is incorrect.", 400, "INVALID_CURRENT_PASSWORD");
      }
      const newHash = await hashPassword(parsed.newPassword);
      await dbExecute(
        `UPDATE users SET full_name = ?, email = ?, phone_number = ?, password_hash = ?, updated_by = ? WHERE id = ?`,
        [parsed.fullName, parsed.email, parsed.phoneNumber || null, newHash, user.id, user.id]
      );
      await logUserActivity({
        userId: user.id,
        action: "CHANGE_OWN_PASSWORD",
        entityType: "user",
        entityId: user.id,
        description: `User '${user.username}' updated profile and password.`,
        ipAddress: getClientIp(request),
      });
    } else {
      await dbExecute(
        `UPDATE users SET full_name = ?, email = ?, phone_number = ?, updated_by = ? WHERE id = ?`,
        [parsed.fullName, parsed.email, parsed.phoneNumber || null, user.id, user.id]
      );
      await logUserActivity({
        userId: user.id,
        action: "UPDATE_PROFILE",
        entityType: "user",
        entityId: user.id,
        description: `User '${user.username}' updated profile information.`,
        ipAddress: getClientIp(request),
      });
    }

    return NextResponse.json({
      success: true,
      message: "Profile updated successfully.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
