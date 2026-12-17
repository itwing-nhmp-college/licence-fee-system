import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth";
import { getResolvedDbConnectionParams, getSafeDbConfig } from "@/lib/config-vault";
import { assertSameOrigin } from "@/lib/csrf";
import { initializeDatabase } from "@/lib/db/migrations";
import { dbQuery } from "@/lib/db/pool";
import { AppError, handleApiError } from "@/lib/errors";
import type { RowDataPacket } from "mysql2/promise";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireDeveloper();

    const safe = getSafeDbConfig();
    if (!safe.configured) {
      throw new AppError(
        "Please save a MySQL database configuration before initializing tables.",
        400,
        "DB_CONFIG_REQUIRED"
      );
    }

    const params = getResolvedDbConnectionParams();
    const result = await initializeDatabase(params);

    const userCountRows = await dbQuery<RowDataPacket[]>(
      "SELECT COUNT(*) AS cnt FROM users WHERE is_deleted = 0"
    );
    const hasUsers = Number(userCountRows[0]?.cnt || 0) > 0;

    return NextResponse.json({
      success: true,
      message: result.message,
      data: {
        ...result,
        hasUsers,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
