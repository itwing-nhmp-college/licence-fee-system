import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { getDashboardData, type DashboardPreset } from "@/services/dashboard.service";

export async function GET(request: NextRequest) {
  try {
    await requireUser("dashboard:view");
    const sp = request.nextUrl.searchParams;
    const presetParam = sp.get("preset") || "today";
    const allowed: DashboardPreset[] = ["today", "yesterday", "week", "month", "custom"];
    const preset = allowed.includes(presetParam as DashboardPreset)
      ? (presetParam as DashboardPreset)
      : "today";

    const data = await getDashboardData({
      preset,
      fromDate: sp.get("fromDate") || undefined,
      toDate: sp.get("toDate") || undefined,
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    return handleApiError(err);
  }
}
