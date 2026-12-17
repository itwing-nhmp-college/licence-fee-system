import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { getDateRangeCollectionReport } from "@/services/reports.service";

export async function GET(request: NextRequest) {
  try {
    await requireUser("reports:view");
    const sp = request.nextUrl.searchParams;
    const today = new Date().toISOString().slice(0, 10);
    const fromDate = sp.get("fromDate") || today;
    const toDate = sp.get("toDate") || today;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
      throw new AppError("Invalid date range format. Expected YYYY-MM-DD.", 400);
    }

    const data = await getDateRangeCollectionReport({
      fromDate,
      toDate,
      categoryId: sp.get("categoryId") ? Number(sp.get("categoryId")) : null,
      paymentMethod: sp.get("paymentMethod") || undefined,
      enteredBy: sp.get("enteredBy") ? Number(sp.get("enteredBy")) : null,
      challanNumber: sp.get("challanNumber") || undefined,
      cnic: sp.get("cnic") || undefined,
      search: sp.get("search") || undefined,
      sortBy: sp.get("sortBy") || "transaction_date",
      sortDir: sp.get("sortDir") === "asc" ? "asc" : "desc",
      page: Number(sp.get("page") || 1),
      pageSize: Number(sp.get("pageSize") || 25),
      exportAll: sp.get("exportAll") === "true",
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    return handleApiError(err);
  }
}
