import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth";
import { getSafeGoogleDriveConfig } from "@/lib/config-vault";
import { assertSameOrigin } from "@/lib/csrf";
import { handleApiError } from "@/lib/errors";
import { listBackupLogs, runDatabaseBackup } from "@/services/backup.service";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const dev = await requireDeveloper();

    const result = await runDatabaseBackup({
      triggerType: "MANUAL",
      developerUsername: dev.username,
    });

    const gdriveConfig = getSafeGoogleDriveConfig();
    const logs = await listBackupLogs(25);

    return NextResponse.json({
      success: true,
      message: `Backup '${result.fileName}' uploaded to Google Drive folder '${result.folderName}'.`,
      data: {
        backup: result,
        gdriveConfig,
        logs,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
