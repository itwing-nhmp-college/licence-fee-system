import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth";
import {
  getResolvedDbConnectionParams,
  updateDbTestStatusInVault,
} from "@/lib/config-vault";
import { assertSameOrigin } from "@/lib/csrf";
import { testMysqlConnection } from "@/lib/db/pool";
import { handleApiError } from "@/lib/errors";
import { dbConfigSchema } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireDeveloper();

    const body = await request.json().catch(() => ({}));
    const currentParams = getResolvedDbConnectionParams();

    let paramsToTest = currentParams;
    if (body && typeof body === "object" && Object.keys(body).length > 0 && body.host) {
      const parsed = dbConfigSchema.parse(body);
      const effectivePassword =
        parsed.keepExistingPassword && (!parsed.password || parsed.password.length === 0)
          ? currentParams.password
          : parsed.password || "";
      paramsToTest = {
        host: parsed.host,
        port: parsed.port,
        database: parsed.database,
        user: parsed.user,
        password: effectivePassword,
        source: "vault",
      };
    }

    const result = await testMysqlConnection(paramsToTest);
    updateDbTestStatusInVault(result.connected ? "SUCCESS" : "FAILED", result.message);

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
