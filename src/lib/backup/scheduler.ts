import { getResolvedGoogleDriveSecrets } from "@/lib/config-vault";
import { runDatabaseBackup } from "@/services/backup.service";

const globalScheduler = globalThis as unknown as {
  __licenceBackupTimer?: NodeJS.Timeout;
  __licenceLastAttemptDate?: string;
};

function currentLocalDateAndHm(): { ymd: string; hm: string } {
  const now = new Date();
  const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const hm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(
    2,
    "0"
  )}`;
  return { ymd, hm };
}

async function checkAndRunDailyBackup() {
  try {
    const secrets = getResolvedGoogleDriveSecrets();
    if (
      !secrets ||
      !secrets.dailyEnabled ||
      !secrets.folderId ||
      !secrets.clientId ||
      !secrets.clientSecret ||
      !secrets.refreshToken
    ) {
      return;
    }

    const { ymd, hm } = currentLocalDateAndHm();
    if (secrets.lastBackupDate === ymd) return;
    if (globalScheduler.__licenceLastAttemptDate === ymd) return;
    if (hm < secrets.dailyTime) return;

    globalScheduler.__licenceLastAttemptDate = ymd;
    console.info(`[GDRIVE_BACKUP] Starting scheduled daily backup (${ymd} ${hm})...`);
    const res = await runDatabaseBackup({
      triggerType: "DAILY_AUTO",
      developerUsername: "scheduler",
    });
    console.info(
      `[GDRIVE_BACKUP] Daily backup uploaded: ${res.fileName} -> ${res.folderName}`
    );
  } catch (err) {
    console.error(
      "[GDRIVE_BACKUP_SCHEDULER_ERROR]",
      err instanceof Error ? err.message : err
    );
  }
}

export function ensureDailyBackupSchedulerStarted(): void {
  if (globalScheduler.__licenceBackupTimer) return;

  globalScheduler.__licenceBackupTimer = setInterval(() => {
    void checkAndRunDailyBackup();
  }, 60_000);

  if (typeof globalScheduler.__licenceBackupTimer.unref === "function") {
    globalScheduler.__licenceBackupTimer.unref();
  }
}
