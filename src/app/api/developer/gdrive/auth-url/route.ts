import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth";
import { getResolvedGoogleDriveSecrets } from "@/lib/config-vault";
import { generateRandomToken } from "@/lib/crypto";
import { AppError, handleApiError } from "@/lib/errors";
import { buildGoogleOAuthUrl, GDRIVE_OAUTH_STATE_COOKIE } from "@/lib/gdrive";

export async function GET(request: NextRequest) {
  try {
    await requireDeveloper();

    const secrets = getResolvedGoogleDriveSecrets();
    if (!secrets || !secrets.clientId || !secrets.clientSecret) {
      throw new AppError(
        "Please save your Google OAuth Client ID and Client Secret first.",
        400,
        "GDRIVE_CONFIG_REQUIRED"
      );
    }

    const origin = request.nextUrl.origin;
    const redirectUri = `${origin}/api/developer/gdrive/callback`;
    const state = generateRandomToken(24);

    const authUrl = buildGoogleOAuthUrl({
      clientId: secrets.clientId,
      redirectUri,
      state,
    });

    const response = NextResponse.json({
      success: true,
      data: { authUrl, redirectUri },
    });

    response.cookies.set(GDRIVE_OAUTH_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 10,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
