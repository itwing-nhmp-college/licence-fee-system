import { NextRequest, NextResponse } from "next/server";
import { requireDeveloper } from "@/lib/auth";
import {
  getResolvedGoogleDriveSecrets,
  getSafeGoogleDriveConfig,
  updateGoogleDriveFolderMetadataInVault,
} from "@/lib/config-vault";
import { assertSameOrigin } from "@/lib/csrf";
import { AppError, handleApiError } from "@/lib/errors";
import {
  createDriveBackupFolder,
  refreshGoogleAccessToken,
  verifyDriveFolderAccess,
} from "@/lib/gdrive";
import { extractGoogleDriveFolderId } from "@/lib/validation";

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireDeveloper();

    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      folderUrlOrId?: string;
      folderName?: string;
    };

    const secrets = getResolvedGoogleDriveSecrets();
    if (!secrets || !secrets.clientId || !secrets.clientSecret) {
      throw new AppError("Save Google OAuth Client ID & Secret first.", 400);
    }
    if (!secrets.refreshToken) {
      throw new AppError("Please click 'Connect Google Drive' first.", 400);
    }

    const accessToken = await refreshGoogleAccessToken({
      clientId: secrets.clientId,
      clientSecret: secrets.clientSecret,
      refreshToken: secrets.refreshToken,
    });

    if (body.action === "create-folder") {
      const folderName = (body.folderName || "Licence-Fee-DB-Backups").trim();
      const created = await createDriveBackupFolder({ accessToken, folderName });
      updateGoogleDriveFolderMetadataInVault({
        folderUrlOrId: created.webViewLink,
        folderId: created.id,
        folderName: created.name,
      });
      return NextResponse.json({
        success: true,
        message: `Created Google Drive folder '${created.name}' and assigned it.`,
        data: {
          folder: created,
          gdriveConfig: getSafeGoogleDriveConfig(),
        },
      });
    }

    const targetInput = body.folderUrlOrId?.trim() || secrets.folderId;
    const folderId = extractGoogleDriveFolderId(targetInput);
    if (!folderId) {
      throw new AppError("Provide a valid Google Drive folder URL or Folder ID.", 400);
    }

    const folder = await verifyDriveFolderAccess({ accessToken, folderId });
    updateGoogleDriveFolderMetadataInVault({
      folderId: folder.id,
      folderName: folder.name,
      ...(body.folderUrlOrId?.trim() ? { folderUrlOrId: body.folderUrlOrId.trim() } : {}),
    });

    return NextResponse.json({
      success: true,
      message: `Verified Google Drive folder '${folder.name}'.`,
      data: {
        folder,
        gdriveConfig: getSafeGoogleDriveConfig(),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
