import { NextRequest, NextResponse } from "next/server";
import { DEV_SESSION_COOKIE } from "@/lib/auth";
import { assertSameOrigin } from "@/lib/csrf";
import { handleApiError } from "@/lib/errors";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const response = NextResponse.json({ success: true, message: "Developer signed out." });
    response.cookies.set(DEV_SESSION_COOKIE, "", {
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
