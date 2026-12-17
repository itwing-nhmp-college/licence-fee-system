import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, logUserActivity, USER_SESSION_COOKIE } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { dbExecute } from "@/lib/db/pool";
import { handleApiError } from "@/lib/errors";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const user = await getCurrentUser();

    if (user) {
      await dbExecute(
        `UPDATE login_history SET logout_at = NOW() WHERE session_jti = ? AND user_id = ? AND logout_at IS NULL`,
        [user.sessionJti, user.id]
      ).catch(() => {});

      await logUserActivity({
        userId: user.id,
        action: "LOGOUT",
        entityType: "session",
        entityId: user.sessionJti,
        description: `User '${user.username}' signed out.`,
        ipAddress: getClientIp(request),
      });
    }

    const response = NextResponse.json({ success: true, message: "Signed out successfully." });
    response.cookies.set(USER_SESSION_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
