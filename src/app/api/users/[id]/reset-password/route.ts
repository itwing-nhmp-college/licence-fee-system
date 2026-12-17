import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { AppError, handleApiError } from "@/lib/errors";
import { passwordPolicySchema } from "@/lib/validation";
import { generateResetTokenForUser, resetUserPasswordByAdmin } from "@/services/users.service";

const bodySchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("direct"),
    newPassword: passwordPolicySchema,
  }),
  z.object({
    mode: z.literal("token"),
  }),
]);

export async function POST(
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
    const parsed = bodySchema.parse(body);

    if (parsed.mode === "direct") {
      await resetUserPasswordByAdmin(userId, parsed.newPassword, actor.id, getClientIp(request));
      return NextResponse.json({
        success: true,
        message: "User password reset successfully.",
      });
    }

    const linkData = await generateResetTokenForUser(userId, actor.id, getClientIp(request));
    return NextResponse.json({
      success: true,
      message: "One-time password reset link generated.",
      data: linkData,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
