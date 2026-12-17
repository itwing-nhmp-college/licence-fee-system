import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { getUserPerformanceReport } from "@/services/reports.service";

export async function GET(request: NextRequest) {
  try {
    await requireUser("reports:view");
    const sp = request.nextUrl.searchParams;
    const today = new Date().toISOString().slice(0, 10);
    const monthStart = `${today.slice(0, 8)}01`;
    const fromDate = sp.get("fromDate") || monthStart;
    const toDate = sp.get("toDate") || today;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
      throw new AppError("Invalid date format. Expected YYYY-MM-DD.", 400);
    }

    const data = await getUserPerformanceReport({
      fromDate,
      toDate,
      userId: sp.get("userId") ? Number(sp.get("userId")) : null,
      categoryId: sp.get("categoryId") ? Number(sp.get("categoryId")) : null,
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    return handleApiError(err);
  }
}
