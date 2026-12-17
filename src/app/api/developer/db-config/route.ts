import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth";
import {
  getResolvedDbConnectionParams,
  getSafeDbConfig,
  saveDbConfigToVault,
} from "@/lib/config-vault";
import { assertSameOrigin } from "@/lib/csrf";
import { dbExecute, resetPool, testMysqlConnection } from "@/lib/db/pool";
import { handleApiError } from "@/lib/errors";
import { dbConfigSchema } from "@/lib/validation";

export async function GET() {
  try {
    await requireDeveloper();
    const safeConfig = getSafeDbConfig();
    return NextResponse.json({ success: true, data: safeConfig });
  } catch (err) {
    return handleApiError(err);
  }
}

async function saveOrUpdateConfig(request: NextRequest) {
  assertSameOrigin(request);
  await requireDeveloper();

  const body = await request.json();
  const parsed = dbConfigSchema.parse(body);

  const currentParams = getResolvedDbConnectionParams();
  const effectivePassword =
    parsed.keepExistingPassword && (!parsed.password || parsed.password.length === 0)
      ? currentParams.password
      : parsed.password || "";

  const testResult = await testMysqlConnection({
    host: parsed.host,
    port: parsed.port,
    database: parsed.database,
    user: parsed.user,
    password: effectivePassword,
  });

  const { safeConfig, encryptedPassword } = saveDbConfigToVault({
    host: parsed.host,
    port: parsed.port,
    database: parsed.database,
    user: parsed.user,
    password: parsed.password,
    keepExistingPassword: parsed.keepExistingPassword,
    lastTestedAt: new Date().toISOString(),
    lastTestStatus: testResult.connected ? "SUCCESS" : "FAILED",
    lastTestMessage: testResult.message,
  });

  await resetPool();

  // Best-effort sync to database_configurations table if DB & tables exist
  if (testResult.connected && testResult.tablesInitialized) {
    try {
      await dbExecute(
        `INSERT INTO database_configurations
          (config_name, db_host, db_port, db_name, db_user, encrypted_password, is_active, last_tested_at, last_test_status, last_test_message)
         VALUES ('primary', ?, ?, ?, ?, ?, 1, NOW(), ?, ?)
         ON DUPLICATE KEY UPDATE
           db_host = VALUES(db_host),
           db_port = VALUES(db_port),
           db_name = VALUES(db_name),
           db_user = VALUES(db_user),
           encrypted_password = VALUES(encrypted_password),
           last_tested_at = NOW(),
           last_test_status = VALUES(last_test_status),
           last_test_message = VALUES(last_test_message)`,
        [
          parsed.host,
          parsed.port,
          parsed.database,
          parsed.user,
          encryptedPassword,
          testResult.connected ? "SUCCESS" : "FAILED",
          testResult.message.slice(0, 500),
        ]
      );
    } catch {
      // ignore if table not initialized yet
    }
  }

  return NextResponse.json({
    success: true,
    message: "Database configuration encrypted and saved.",
    data: {
      dbConfig: safeConfig,
      liveStatus: testResult,
    },
  });
}

export async function POST(request: NextRequest) {
  try {
    return await saveOrUpdateConfig(request);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: NextRequest) {
  try {
    return await saveOrUpdateConfig(request);
  } catch (err) {
    return handleApiError(err);
  }
}
