import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { AppError, handleApiError } from "@/lib/errors";
import { setCategoryStatus } from "@/services/categories.service";

const statusSchema = z.object({
  status: z.enum(["ACTIVE", "INACTIVE"]),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("categories:manage");
    const { id } = await context.params;
    const categoryId = Number(id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new AppError("Invalid category ID.", 400);
    }

    const body = await request.json();
    const parsed = statusSchema.parse(body);

    await setCategoryStatus(categoryId, parsed.status, actor.id, getClientIp(request));
    return NextResponse.json({
      success: true,
      message: `Licence category ${parsed.status === "ACTIVE" ? "activated" : "deactivated"}.`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
