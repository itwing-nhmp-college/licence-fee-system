export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureDailyBackupSchedulerStarted } = await import("@/lib/backup/scheduler");
    ensureDailyBackupSchedulerStarted();
  }
}
