import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/errors";
import { listTransactions } from "@/services/transactions.service";

export async function GET(request: NextRequest) {
  try {
    await requireUser("transactions:view");
    const sp = request.nextUrl.searchParams;
    const data = await listTransactions({
      cnic: sp.get("cnic") || undefined,
      challan: sp.get("challan") || undefined,
      categoryId: sp.get("categoryId") ? Number(sp.get("categoryId")) : null,
      paymentMethod: sp.get("paymentMethod") || undefined,
      status: sp.get("status") || undefined,
      enteredBy: sp.get("enteredBy") ? Number(sp.get("enteredBy")) : null,
      fromDate: sp.get("fromDate") || undefined,
      toDate: sp.get("toDate") || undefined,
      search: sp.get("search") || undefined,
      sortBy: sp.get("sortBy") || "transaction_date",
      sortDir: sp.get("sortDir") === "asc" ? "asc" : "desc",
      page: Number(sp.get("page") || 1),
      pageSize: Number(sp.get("pageSize") || 25),
    });

    return NextResponse.json({ success: true, data });
  } catch (err) {
    return handleApiError(err);
  }
}
