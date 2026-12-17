import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { AppError, handleApiError } from "@/lib/errors";
import { lookupApplicantByCnic } from "@/services/data-entry.service";

export async function GET(request: NextRequest) {
  try {
    await requireUser(["data_entry:create", "transactions:view", "reports:view"]);
    const cnic = request.nextUrl.searchParams.get("cnic") || "";
    if (!cnic.trim()) {
      throw new AppError("CNIC query parameter is required.", 400);
    }
    const result = await lookupApplicantByCnic(cnic);
    return NextResponse.json({ success: true, data: result });
  } catch (err) {
    return handleApiError(err);
  }
}
