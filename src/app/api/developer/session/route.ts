import { NextResponse } from "next/server";
import { getCurrentDeveloper } from "@/lib/auth";
import { ensureDailyBackupSchedulerStarted } from "@/lib/backup/scheduler";
import {
  getResolvedDbConnectionParams,
  getSafeDbConfig,
  getSafeGoogleDriveConfig,
} from "@/lib/config-vault";
import { testMysqlConnection } from "@/lib/db/pool";
import { handleApiError } from "@/lib/errors";
import { listBackupLogs } from "@/services/backup.service";

export async function GET() {
  try {
    const developer = await getCurrentDeveloper();
    if (!developer) {
      return NextResponse.json(
        { success: false, error: { code: "DEV_UNAUTHORIZED", message: "Not authenticated" } },
        { status: 401 }
      );
    }

    ensureDailyBackupSchedulerStarted();

    const safeConfig = getSafeDbConfig();
    const gdriveConfig = getSafeGoogleDriveConfig();
    const backupLogs = await listBackupLogs(25);

    let liveStatus = {
      connected: false,
      serverVersion: null as string | null,
      databaseExists: false,
      tablesInitialized: false,
      tableCount: 0,
      message: "Database not configured yet.",
    };

    if (safeConfig.configured) {
      const params = getResolvedDbConnectionParams();
      liveStatus = await testMysqlConnection(params);
    }

    return NextResponse.json({
      success: true,
      data: {
        developer,
        dbConfig: safeConfig,
        liveStatus,
        gdriveConfig,
        backupLogs,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
