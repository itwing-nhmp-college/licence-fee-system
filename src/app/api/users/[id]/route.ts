import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { AppError, handleApiError } from "@/lib/errors";
import { updateUserSchema } from "@/lib/validation";
import { deleteUser, getUserDetails, updateUser } from "@/services/users.service";

type Params = { params: Promise<{ id: string }> };

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError("Invalid user ID.", 400, "INVALID_ID");
  }
  return id;
}

export async function GET(_request: NextRequest, context: Params) {
  try {
    await requireUser("users:view");
    const { id } = await context.params;
    const details = await getUserDetails(parseId(id));
    return NextResponse.json({ success: true, data: details });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: NextRequest, context: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("users:manage");
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateUserSchema.parse(body);

    await updateUser(parseId(id), parsed, actor.id, getClientIp(request));
    return NextResponse.json({ success: true, message: "User updated successfully." });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: NextRequest, context: Params) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("users:manage");
    const { id } = await context.params;

    const result = await deleteUser(parseId(id), actor.id, getClientIp(request));
    return NextResponse.json({
      success: true,
      message: result.hadTransactions
        ? "User has financial transactions and was soft-deleted to preserve audit integrity."
        : "User deleted successfully.",
      data: result,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
