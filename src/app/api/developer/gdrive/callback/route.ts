import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentDeveloper } from "@/lib/auth";
import {
  getResolvedGoogleDriveSecrets,
  saveGoogleDriveTokensInVault,
} from "@/lib/config-vault";
import {
  exchangeGoogleAuthCode,
  fetchGoogleUserEmail,
  GDRIVE_OAUTH_STATE_COOKIE,
  verifyDriveFolderAccess,
} from "@/lib/gdrive";

function redirectWithStatus(origin: string, params: Record<string, string>) {
  const url = new URL("/developer", origin);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  const res = NextResponse.redirect(url);
  res.cookies.set(GDRIVE_OAUTH_STATE_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin;

  try {
    const dev = await getCurrentDeveloper();
    if (!dev) {
      return NextResponse.redirect(new URL("/developer/login", origin));
    }

    const oauthError = request.nextUrl.searchParams.get("error");
    if (oauthError) {
      return redirectWithStatus(origin, {
        gdrive_error: `Google authorization cancelled or denied (${oauthError}).`,
      });
    }

    const code = request.nextUrl.searchParams.get("code") || "";
    const state = request.nextUrl.searchParams.get("state") || "";
    const expectedState = request.cookies.get(GDRIVE_OAUTH_STATE_COOKIE)?.value || "";

    if (!code || !state || !expectedState) {
      return redirectWithStatus(origin, {
        gdrive_error: "Invalid or expired OAuth state. Please try connecting again.",
      });
    }

    const a = Buffer.from(state);
    const b = Buffer.from(expectedState);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return redirectWithStatus(origin, {
        gdrive_error: "OAuth CSRF state mismatch. Please retry connecting.",
      });
    }

    const secrets = getResolvedGoogleDriveSecrets();
    if (!secrets || !secrets.clientId || !secrets.clientSecret) {
      return redirectWithStatus(origin, {
        gdrive_error: "Google OAuth Client ID/Secret missing in Developer configuration.",
      });
    }

    const redirectUri = `${origin}/api/developer/gdrive/callback`;
    const tokens = await exchangeGoogleAuthCode({
      code,
      clientId: secrets.clientId,
      clientSecret: secrets.clientSecret,
      redirectUri,
    });

    const email = await fetchGoogleUserEmail(tokens.accessToken);
    let folderName: string | null = null;
    if (secrets.folderId) {
      try {
        const folder = await verifyDriveFolderAccess({
          accessToken: tokens.accessToken,
          folderId: secrets.folderId,
        });
        folderName = folder.name;
      } catch {
        // Folder verification can be tested separately in UI
      }
    }

    saveGoogleDriveTokensInVault({
      refreshToken: tokens.refreshToken,
      connectedEmail: email,
      folderName,
    });

    return redirectWithStatus(origin, {
      gdrive: "connected",
      ...(email ? { gdrive_email: email } : {}),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to connect Google Drive.";
    return redirectWithStatus(origin, { gdrive_error: msg });
  }
}
