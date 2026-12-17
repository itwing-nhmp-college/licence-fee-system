import { initializeDatabase } from "../src/lib/db/migrations";
import { getResolvedDbConnectionParams } from "../src/lib/config-vault";

async function main() {
  const params = getResolvedDbConnectionParams();
  console.log(
    `Initializing MySQL database '${params.database}' on ${params.host}:${params.port}...`
  );
  const res = await initializeDatabase(params);
  console.log(res.message);
  process.exit(0);
}

main().catch((err) => {
  console.error("Database initialization failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
