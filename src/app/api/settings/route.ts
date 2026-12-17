import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { logUserActivity, requireUser } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { dbExecute, dbQuery } from "@/lib/db/pool";
import { handleApiError } from "@/lib/errors";

const settingsUpdateSchema = z.object({
  organization_name: z.string().trim().min(2).max(160),
  organization_subtitle: z.string().trim().min(2).max(160),
  currency_symbol: z.string().trim().min(1).max(10),
});

export async function GET() {
  try {
    await requireUser();
    const rows = await dbQuery<RowDataPacket[]>(
      "SELECT setting_key, setting_value FROM system_settings"
    );
    const settings: Record<string, string> = {};
    for (const r of rows) {
      settings[String(r.setting_key)] = String(r.setting_value);
    }
    return NextResponse.json({ success: true, data: settings });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("settings:manage");
    const body = await request.json();
    const parsed = settingsUpdateSchema.parse(body);

    for (const [key, value] of Object.entries(parsed)) {
      await dbExecute(
        `INSERT INTO system_settings (setting_key, setting_value, updated_by)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
        [key, value, actor.id]
      );
    }

    await logUserActivity({
      userId: actor.id,
      action: "UPDATE_SYSTEM_SETTINGS",
      entityType: "system_settings",
      description: `Updated organization/system settings.`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json({ success: true, message: "System settings saved." });
  } catch (err) {
    return handleApiError(err);
  }
}
