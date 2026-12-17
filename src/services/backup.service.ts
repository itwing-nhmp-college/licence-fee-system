import fs from "node:fs";
import type { RowDataPacket } from "mysql2/promise";
import {
  getResolvedDbConnectionParams,
  getResolvedGoogleDriveSecrets,
  recordGoogleDriveBackupRunInVault,
  updateGoogleDriveFolderMetadataInVault,
} from "@/lib/config-vault";
import { createCompressedMysqlDump } from "@/lib/backup/mysql-dump";
import { dbExecute, dbQuery } from "@/lib/db/pool";
import { AppError } from "@/lib/errors";
import {
  applyDriveRetentionPolicy,
  refreshGoogleAccessToken,
  uploadGzipFileToDriveResumable,
  verifyDriveFolderAccess,
} from "@/lib/gdrive";

const globalBackupState = globalThis as unknown as {
  __licenceBackupRunning?: boolean;
};

function todayLocalYmd(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

async function ensureBackupLogsTable(): Promise<boolean> {
  try {
    await dbExecute(`
      CREATE TABLE IF NOT EXISTS backup_logs (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        trigger_type ENUM('MANUAL', 'DAILY_AUTO', 'CLI') NOT NULL DEFAULT 'MANUAL',
        file_name VARCHAR(200) NOT NULL,
        file_size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
        drive_folder_id VARCHAR(120) NOT NULL,
        drive_file_id VARCHAR(160) NULL,
        drive_web_view_link VARCHAR(500) NULL,
        status ENUM('SUCCESS', 'FAILED') NOT NULL,
        error_message TEXT NULL,
        triggered_by_developer VARCHAR(80) NULL,
        started_at DATETIME NOT NULL,
        completed_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_bl_status (status),
        KEY idx_bl_created (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    return true;
  } catch {
    return false;
  }
}

export async function listBackupLogs(limit = 25) {
  try {
    const ok = await ensureBackupLogsTable();
    if (!ok) return [];
    const rows = await dbQuery<RowDataPacket[]>(
      `SELECT id, trigger_type, file_name, file_size_bytes, drive_folder_id,
              drive_file_id, drive_web_view_link, status, error_message,
              triggered_by_developer, started_at, completed_at
       FROM backup_logs
       ORDER BY started_at DESC, id DESC
       LIMIT ?`,
      [limit]
    );
    return rows;
  } catch {
    return [];
  }
}

export async function runDatabaseBackup(options: {
  triggerType: "MANUAL" | "DAILY_AUTO" | "CLI";
  developerUsername?: string | null;
}): Promise<{
  fileName: string;
  sizeBytes: number;
  driveFileId: string;
  driveWebViewLink: string | null;
  folderName: string;
  prunedCount: number;
}> {
  if (globalBackupState.__licenceBackupRunning) {
    throw new AppError(
      "A database backup is already in progress. Please wait for it to finish.",
      409,
      "BACKUP_IN_PROGRESS"
    );
  }

  globalBackupState.__licenceBackupRunning = true;
  let tempFilePath: string | null = null;
  let fileName = "pending-backup.sql.gz";
  let sizeBytes = 0;

  const secrets = getResolvedGoogleDriveSecrets();
  const dbParams = getResolvedDbConnectionParams();
  const startedAt = new Date().toISOString().slice(0, 19).replace("T", " ");

  try {
    if (!secrets || !secrets.clientId || !secrets.clientSecret) {
      throw new AppError(
        "Google Drive OAuth configuration is incomplete.",
        400,
        "GDRIVE_NOT_CONFIGURED"
      );
    }
    if (!secrets.refreshToken) {
      throw new AppError(
        "Google Drive account is not connected yet. Click 'Connect Google Drive' first.",
        400,
        "GDRIVE_NOT_CONNECTED"
      );
    }
    if (!secrets.folderId) {
      throw new AppError(
        "Google Drive target folder link is not configured.",
        400,
        "GDRIVE_FOLDER_REQUIRED"
      );
    }
    if (dbParams.source === "unconfigured") {
      throw new AppError(
        "MySQL database is not configured yet.",
        400,
        "DB_NOT_CONFIGURED"
      );
    }

    const accessToken = await refreshGoogleAccessToken({
      clientId: secrets.clientId,
      clientSecret: secrets.clientSecret,
      refreshToken: secrets.refreshToken,
    });

    const folderInfo = await verifyDriveFolderAccess({
      accessToken,
      folderId: secrets.folderId,
    });

    updateGoogleDriveFolderMetadataInVault({ folderName: folderInfo.name });

    const dump = await createCompressedMysqlDump({
      mysqldumpPath: secrets.mysqldumpPath,
    });
    tempFilePath = dump.filePath;
    fileName = dump.fileName;
    sizeBytes = dump.sizeBytes;

    const uploaded = await uploadGzipFileToDriveResumable({
      accessToken,
      folderId: secrets.folderId,
      fileName: dump.fileName,
      filePath: dump.filePath,
    });

    const prunedCount = await applyDriveRetentionPolicy({
      accessToken,
      folderId: secrets.folderId,
      databaseName: dbParams.database,
      retentionCount: secrets.retentionCount,
    });

    const todayYmd = todayLocalYmd();
    const successMsg = `Uploaded ${uploaded.name} (${(sizeBytes / 1024).toFixed(1)} KB) to '${folderInfo.name}'.`;
    recordGoogleDriveBackupRunInVault({
      status: "SUCCESS",
      message: successMsg,
      backupDate: todayYmd,
    });

    const hasLogsTable = await ensureBackupLogsTable();
    if (hasLogsTable) {
      await dbExecute(
        `INSERT INTO backup_logs
          (trigger_type, file_name, file_size_bytes, drive_folder_id, drive_file_id,
           drive_web_view_link, status, triggered_by_developer, started_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, 'SUCCESS', ?, ?, NOW())`,
        [
          options.triggerType,
          uploaded.name,
          sizeBytes,
          secrets.folderId,
          uploaded.id,
          uploaded.webViewLink,
          options.developerUsername || null,
          startedAt,
        ]
      ).catch(() => {});
    }

    return {
      fileName: uploaded.name,
      sizeBytes,
      driveFileId: uploaded.id,
      driveWebViewLink: uploaded.webViewLink,
      folderName: folderInfo.name,
      prunedCount,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Database backup failed.";
    recordGoogleDriveBackupRunInVault({
      status: "FAILED",
      message: errMsg,
    });

    if (dbParams.source !== "unconfigured") {
      const hasLogsTable = await ensureBackupLogsTable();
      if (hasLogsTable) {
        await dbExecute(
          `INSERT INTO backup_logs
            (trigger_type, file_name, file_size_bytes, drive_folder_id, status,
             error_message, triggered_by_developer, started_at, completed_at)
           VALUES (?, ?, ?, ?, 'FAILED', ?, ?, ?, NOW())`,
          [
            options.triggerType,
            fileName,
            sizeBytes,
            secrets?.folderId || "unconfigured",
            errMsg,
            options.developerUsername || null,
            startedAt,
          ]
        ).catch(() => {});
      }
    }

    throw err;
  } finally {
    globalBackupState.__licenceBackupRunning = false;
    if (tempFilePath && fs.existsSync(tempFilePath)) {
      try {
        fs.unlinkSync(tempFilePath);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}
