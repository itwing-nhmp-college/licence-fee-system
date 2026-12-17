import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth";
import { ensureDailyBackupSchedulerStarted } from "@/lib/backup/scheduler";
import {
  disconnectGoogleDriveInVault,
  getSafeGoogleDriveConfig,
  saveGoogleDriveConfigToVault,
} from "@/lib/config-vault";
import { assertSameOrigin } from "@/lib/csrf";
import { handleApiError } from "@/lib/errors";
import { googleDriveConfigSchema } from "@/lib/validation";
import { listBackupLogs } from "@/services/backup.service";

export async function GET() {
  try {
    await requireDeveloper();
    ensureDailyBackupSchedulerStarted();
    const gdriveConfig = getSafeGoogleDriveConfig();
    const logs = await listBackupLogs(25);
    return NextResponse.json({
      success: true,
      data: {
        gdriveConfig,
        logs,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireDeveloper();
    ensureDailyBackupSchedulerStarted();

    const body = await request.json();
    const parsed = googleDriveConfigSchema.parse(body);

    const saved = saveGoogleDriveConfigToVault({
      folderUrlOrId: parsed.folderUrlOrId,
      clientId: parsed.clientId,
      clientSecret: parsed.clientSecret,
      keepExistingClientSecret: parsed.keepExistingClientSecret,
      dailyEnabled: parsed.dailyEnabled,
      dailyTime: parsed.dailyTime,
      retentionCount: parsed.retentionCount,
      mysqldumpPath: parsed.mysqldumpPath || null,
    });

    return NextResponse.json({
      success: true,
      message: "Google Drive backup configuration encrypted and saved.",
      data: saved,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireDeveloper();
    const updated = disconnectGoogleDriveInVault();
    return NextResponse.json({
      success: true,
      message: "Disconnected Google Drive authorization.",
      data: updated,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
