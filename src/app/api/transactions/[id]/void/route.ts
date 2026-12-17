import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { AppError, handleApiError } from "@/lib/errors";
import { voidTransactionSchema } from "@/lib/validation";
import { voidTransaction } from "@/services/transactions.service";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("transactions:void");
    const { id } = await context.params;
    const txId = Number(id);
    if (!Number.isInteger(txId) || txId <= 0) {
      throw new AppError("Invalid transaction ID.", 400);
    }

    const body = await request.json();
    const parsed = voidTransactionSchema.parse(body);

    await voidTransaction(txId, parsed.reason, actor, getClientIp(request));
    return NextResponse.json({
      success: true,
      message: "Transaction voided and excluded from collection totals.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
