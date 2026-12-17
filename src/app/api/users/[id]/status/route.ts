import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { AppError, handleApiError } from "@/lib/errors";
import { setUserStatus } from "@/services/users.service";

const statusSchema = z.object({
  status: z.enum(["ACTIVE", "INACTIVE"]),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    assertSameOrigin(request);
    const actor = await requireUser("users:manage");
    const { id } = await context.params;
    const userId = Number(id);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new AppError("Invalid user ID.", 400);
    }

    const body = await request.json();
    const parsed = statusSchema.parse(body);

    await setUserStatus(userId, parsed.status, actor.id, getClientIp(request));
    return NextResponse.json({
      success: true,
      message: `User ${parsed.status === "ACTIVE" ? "activated" : "deactivated"} successfully.`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
