import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { AppError, handleApiError } from "@/lib/errors";
import { updateTransactionSchema } from "@/lib/validation";
import { getTransactionDetails, updateTransaction } from "@/services/transactions.service";

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError("Invalid transaction ID.", 400);
  }
  return id;
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireUser("transactions:view");
    const { id } = await context.params;
    const data = await getTransactionDetails(parseId(id));
    return NextResponse.json({ success: true, data });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("transactions:edit");
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateTransactionSchema.parse(body);

    await updateTransaction(parseId(id), parsed, actor, getClientIp(request));
    return NextResponse.json({
      success: true,
      message: "Transaction updated and recorded in the audit log.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
