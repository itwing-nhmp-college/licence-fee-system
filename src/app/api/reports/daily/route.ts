import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { getDailyCollectionReport } from "@/services/reports.service";

export async function GET(request: NextRequest) {
  try {
    await requireUser("reports:view");
    const dateParam = request.nextUrl.searchParams.get("date");
    const today = new Date();
    const defaultDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(today.getDate()).padStart(2, "0")}`;
    const date = dateParam || defaultDate;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new AppError("Invalid date format. Expected YYYY-MM-DD.", 400);
    }

    const data = await getDailyCollectionReport(date);
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return handleApiError(err);
  }
}
