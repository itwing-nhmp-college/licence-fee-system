import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { AppError, handleApiError } from "@/lib/errors";
import { categorySchema } from "@/lib/validation";
import { deleteCategory, updateCategory } from "@/services/categories.service";

function parseId(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new AppError("Invalid category ID.", 400);
  }
  return id;
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("categories:manage");
    const { id } = await context.params;
    const body = await request.json();
    const parsed = categorySchema.parse(body);

    await updateCategory(parseId(id), parsed, actor.id, getClientIp(request));
    return NextResponse.json({ success: true, message: "Licence category updated successfully." });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("categories:manage");
    const { id } = await context.params;
    const result = await deleteCategory(parseId(id), actor.id, getClientIp(request));
    return NextResponse.json({
      success: true,
      message: result.softDeleted
        ? "Category has existing transactions and was soft-deleted so historical records remain intact."
        : "Licence category deleted successfully.",
      data: result,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
