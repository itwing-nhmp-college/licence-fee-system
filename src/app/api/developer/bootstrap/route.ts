import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword } from "@/lib/auth";
import { createDeveloperAccount, hasAnyDeveloperAccount } from "@/lib/config-vault";
import { assertSameOrigin } from "@/lib/csrf";
import { AppError, handleApiError } from "@/lib/errors";
import { passwordPolicySchema } from "@/lib/validation";

const BOOTSTRAP_TOKEN_FILE = path.join(process.cwd(), "data", "bootstrap-token.txt");

function getOrCreateBootstrapToken(): string {
  const envToken = process.env.DEVELOPER_BOOTSTRAP_TOKEN?.trim();
  if (envToken && envToken !== "replace-with-one-time-bootstrap-token") {
    return envToken;
  }
  const dir = path.dirname(BOOTSTRAP_TOKEN_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (fs.existsSync(BOOTSTRAP_TOKEN_FILE)) {
    const existing = fs.readFileSync(BOOTSTRAP_TOKEN_FILE, "utf8").trim();
    if (existing.length >= 16) return existing;
  }
  const generated = crypto.randomBytes(24).toString("hex");
  fs.writeFileSync(BOOTSTRAP_TOKEN_FILE, generated, { mode: 0o600 });
  console.info(
    `[DEV_BOOTSTRAP] One-time Developer Bootstrap Token generated at data/bootstrap-token.txt`
  );
  return generated;
}

const bootstrapSchema = z.object({
  bootstrapToken: z.string().trim().min(8, "Bootstrap token is required"),
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/, "Invalid username characters"),
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email().max(120).optional().or(z.literal("")),
  password: passwordPolicySchema,
});

export async function GET() {
  try {
    const initialized = hasAnyDeveloperAccount();
    if (!initialized) {
      getOrCreateBootstrapToken();
    }
    return NextResponse.json({
      success: true,
      data: {
        hasDeveloper: initialized,
        tokenLocationHint: initialized
          ? null
          : process.env.DEVELOPER_BOOTSTRAP_TOKEN &&
              process.env.DEVELOPER_BOOTSTRAP_TOKEN !== "replace-with-one-time-bootstrap-token"
            ? "Configured via DEVELOPER_BOOTSTRAP_TOKEN environment variable"
            : "Generated locally in data/bootstrap-token.txt on the server",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);

    if (hasAnyDeveloperAccount()) {
      throw new AppError(
        "Developer account already initialized. Bootstrap endpoint is disabled.",
        403,
        "BOOTSTRAP_LOCKED"
      );
    }

    const body = await request.json();
    const parsed = bootstrapSchema.parse(body);

    const expectedToken = getOrCreateBootstrapToken();
    const providedBuf = Buffer.from(parsed.bootstrapToken);
    const expectedBuf = Buffer.from(expectedToken);

    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      throw new AppError("Invalid bootstrap token.", 403, "INVALID_BOOTSTRAP_TOKEN");
    }

    const passwordHash = await hashPassword(parsed.password);
    const dev = createDeveloperAccount({
      username: parsed.username,
      passwordHash,
      fullName: parsed.fullName,
      email: parsed.email || null,
    });

    if (fs.existsSync(BOOTSTRAP_TOKEN_FILE)) {
      fs.unlinkSync(BOOTSTRAP_TOKEN_FILE);
    }

    return NextResponse.json(
      {
        success: true,
        message: "Initial developer account created securely. You can now sign in.",
        data: {
          id: dev.id,
          username: dev.username,
          fullName: dev.fullName,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
