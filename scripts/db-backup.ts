import { resetPool } from "../src/lib/db/pool";
import { runDatabaseBackup } from "../src/services/backup.service";

async function main() {
  console.log("=== MySQL -> Google Drive Backup ===");
  const result = await runDatabaseBackup({
    triggerType: "CLI",
    developerUsername: "cli",
  });
  await resetPool();
  console.log(`Uploaded: ${result.fileName}`);
  console.log(`Size: ${(result.sizeBytes / 1024).toFixed(1)} KB`);
  console.log(`Drive Folder: ${result.folderName}`);
  if (result.driveWebViewLink) {
    console.log(`Drive Link: ${result.driveWebViewLink}`);
  }
  if (result.prunedCount > 0) {
    console.log(`Retention pruned ${result.prunedCount} older backup(s).`);
  }
}

main().catch(async (err) => {
  await resetPool().catch(() => {});
  console.error("Backup failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
