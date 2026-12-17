import { NextResponse } from "next/server";
import { getSafeDbConfig } from "@/lib/config-vault";
import { dbQuery } from "@/lib/db/pool";
import type { RowDataPacket } from "mysql2/promise";

export async function GET() {
  const safe = getSafeDbConfig();
  if (!safe.configured) {
    return NextResponse.json({
      success: true,
      status: "unconfigured",
      databaseConfigured: false,
      databaseConnected: false,
    });
  }

  try {
    await dbQuery<RowDataPacket[]>("SELECT 1 AS ok");
    return NextResponse.json({
      success: true,
      status: "healthy",
      databaseConfigured: true,
      databaseConnected: true,
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        status: "degraded",
        databaseConfigured: true,
        databaseConnected: false,
      },
      { status: 503 }
    );
  }
}
