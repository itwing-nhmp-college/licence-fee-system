import fs from "node:fs";
import { AppError } from "./errors";

export const GDRIVE_OAUTH_STATE_COOKIE = "lf_gdrive_oauth_state";

const DRIVE_SCOPE =
  "https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/userinfo.email";

const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024; // 8 MiB (multiple of 256 KiB required by Google resumable uploads)

export function buildGoogleOAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", DRIVE_SCOPE);
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", params.state);
  return url.toString();
}

export async function exchangeGoogleAuthCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<{ accessToken: string; refreshToken: string }> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new AppError(
      data.error_description || data.error || "Failed to exchange Google OAuth code.",
      400,
      "GDRIVE_OAUTH_FAILED"
    );
  }

  if (!data.refresh_token) {
    throw new AppError(
      "Google did not return a refresh token. Please remove prior app access in your Google Account permissions and reconnect.",
      400,
      "GDRIVE_NO_REFRESH_TOKEN"
    );
  }

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
  };
}

export async function fetchGoogleUserEmail(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { email?: string };
    return data.email || null;
  } catch {
    return null;
  }
}

export async function refreshGoogleAccessToken(params: {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}): Promise<string> {
  const body = new URLSearchParams({
    client_id: params.clientId,
    client_secret: params.clientSecret,
    refresh_token: params.refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = (await res.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    const isRevoked = data.error === "invalid_grant";
    throw new AppError(
      isRevoked
        ? "Google Drive authorization was expired or revoked (if OAuth consent screen was in Testing mode, switch it to 'In Production' and reconnect)."
        : data.error_description || data.error || "Failed to refresh Google Drive access token.",
      401,
      "GDRIVE_TOKEN_INVALID"
    );
  }

  return data.access_token;
}

export async function verifyDriveFolderAccess(params: {
  accessToken: string;
  folderId: string;
}): Promise<{ id: string; name: string; webViewLink: string | null }> {
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(params.folderId)}`);
  url.searchParams.set("fields", "id,name,mimeType,trashed,webViewLink");
  url.searchParams.set("supportsAllDrives", "true");

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${params.accessToken}` },
  });

  const data = (await res.json()) as {
    id?: string;
    name?: string;
    mimeType?: string;
    trashed?: boolean;
    webViewLink?: string;
    error?: { message?: string; code?: number };
  };

  if (!res.ok || !data.id) {
    throw new AppError(
      data.error?.message || "Target Google Drive folder could not be accessed.",
      res.status === 404 ? 404 : 400,
      "GDRIVE_FOLDER_INACCESSIBLE"
    );
  }

  if (data.mimeType !== "application/vnd.google-apps.folder") {
    throw new AppError(
      "The provided Google Drive link does not point to a folder.",
      400,
      "GDRIVE_NOT_A_FOLDER"
    );
  }

  if (data.trashed) {
    throw new AppError("Target Google Drive folder is in Trash.", 400, "GDRIVE_FOLDER_TRASHED");
  }

  return {
    id: data.id,
    name: data.name || "Drive Folder",
    webViewLink: data.webViewLink || null,
  };
}

export async function createDriveBackupFolder(params: {
  accessToken: string;
  folderName: string;
}): Promise<{ id: string; name: string; webViewLink: string }> {
  const res = await fetch(
    "https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: params.folderName,
        mimeType: "application/vnd.google-apps.folder",
      }),
    }
  );

  const data = (await res.json()) as {
    id?: string;
    name?: string;
    webViewLink?: string;
    error?: { message?: string };
  };

  if (!res.ok || !data.id) {
    throw new AppError(
      data.error?.message || "Failed to create Google Drive backup folder.",
      400,
      "GDRIVE_CREATE_FOLDER_FAILED"
    );
  }

  return {
    id: data.id,
    name: data.name || params.folderName,
    webViewLink:
      data.webViewLink || `https://drive.google.com/drive/folders/${data.id}`,
  };
}

export async function uploadGzipFileToDriveResumable(params: {
  accessToken: string;
  folderId: string;
  fileName: string;
  filePath: string;
}): Promise<{ id: string; name: string; sizeBytes: number; webViewLink: string | null }> {
  const stat = fs.statSync(params.filePath);
  const totalBytes = stat.size;

  const initUrl = new URL("https://www.googleapis.com/upload/drive/v3/files");
  initUrl.searchParams.set("uploadType", "resumable");
  initUrl.searchParams.set("supportsAllDrives", "true");
  initUrl.searchParams.set("fields", "id,name,size,webViewLink");

  const initRes = await fetch(initUrl.toString(), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": "application/gzip",
      "X-Upload-Content-Length": String(totalBytes),
    },
    body: JSON.stringify({
      name: params.fileName,
      parents: [params.folderId],
    }),
  });

  if (!initRes.ok) {
    const errBody = await initRes.text();
    throw new AppError(
      `Failed to initiate Google Drive upload: ${errBody}`,
      400,
      "GDRIVE_UPLOAD_INIT_FAILED"
    );
  }

  const uploadUrl = initRes.headers.get("location");
  if (!uploadUrl) {
    throw new AppError("Google Drive did not return a resumable upload location.", 500);
  }

  const fd = fs.openSync(params.filePath, "r");
  try {
    let offset = 0;
    let uploadedResult: {
      id?: string;
      name?: string;
      size?: string;
      webViewLink?: string;
    } | null = null;

    while (offset < totalBytes) {
      const chunkLen = Math.min(UPLOAD_CHUNK_BYTES, totalBytes - offset);
      const buffer = Buffer.allocUnsafe(chunkLen);
      const bytesRead = fs.readSync(fd, buffer, 0, chunkLen, offset);
      const slice = bytesRead === chunkLen ? buffer : buffer.subarray(0, bytesRead);
      const endByte = offset + bytesRead - 1;

      const chunkRes = await fetch(uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Length": String(bytesRead),
          "Content-Range": `bytes ${offset}-${endByte}/${totalBytes}`,
          "Content-Type": "application/gzip",
        },
        body: new Uint8Array(slice),
      });

      if (chunkRes.status === 308) {
        offset += bytesRead;
        continue;
      }

      if (chunkRes.ok) {
        uploadedResult = (await chunkRes.json()) as {
          id?: string;
          name?: string;
          size?: string;
          webViewLink?: string;
        };
        break;
      }

      const errText = await chunkRes.text();
      throw new AppError(
        `Google Drive chunk upload failed (${chunkRes.status}): ${errText}`,
        502,
        "GDRIVE_UPLOAD_FAILED"
      );
    }

    if (!uploadedResult?.id) {
      throw new AppError("Google Drive upload completed without file metadata.", 502);
    }

    return {
      id: uploadedResult.id,
      name: uploadedResult.name || params.fileName,
      sizeBytes: Number(uploadedResult.size || totalBytes),
      webViewLink:
        uploadedResult.webViewLink ||
        `https://drive.google.com/file/d/${uploadedResult.id}/view`,
    };
  } finally {
    fs.closeSync(fd);
  }
}

export async function applyDriveRetentionPolicy(params: {
  accessToken: string;
  folderId: string;
  databaseName: string;
  retentionCount: number;
}): Promise<number> {
  if (params.retentionCount <= 0) return 0;

  const q = `'${params.folderId}' in parents and trashed = false and name contains '${params.databaseName}-' and name contains '.sql.gz'`;
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", q);
  url.searchParams.set("orderBy", "createdTime desc");
  url.searchParams.set("pageSize", "200");
  url.searchParams.set("fields", "files(id,name,createdTime)");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("includeItemsFromAllDrives", "true");

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${params.accessToken}` },
  });
  if (!res.ok) return 0;

  const data = (await res.json()) as {
    files?: { id: string; name: string; createdTime: string }[];
  };
  const files = data.files || [];
  if (files.length <= params.retentionCount) return 0;

  const toDelete = files.slice(params.retentionCount);
  let deleted = 0;
  for (const file of toDelete) {
    const delRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(file.id)}?supportsAllDrives=true`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${params.accessToken}` },
      }
    );
    if (delRes.ok) deleted++;
  }
  return deleted;
}
