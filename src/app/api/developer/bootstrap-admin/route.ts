import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { hashPassword, logUserActivity, requireDeveloper } from "@/lib/auth";
import { assertSameOrigin, getClientIp } from "@/lib/csrf";
import { dbExecute, dbQuery } from "@/lib/db/pool";
import { AppError, handleApiError } from "@/lib/errors";
import { passwordPolicySchema } from "@/lib/validation";

const bootstrapAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  username: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .regex(/^[a-zA-Z0-9._-]+$/),
  email: z.string().trim().email().max(120),
  phoneNumber: z.string().trim().max(30).optional().nullable(),
  password: passwordPolicySchema,
});

export async function GET() {
  try {
    await requireDeveloper();
    try {
      const rows = await dbQuery<RowDataPacket[]>(
        "SELECT COUNT(*) AS cnt FROM users WHERE is_deleted = 0"
      );
      return NextResponse.json({
        success: true,
        data: { hasUsers: Number(rows[0]?.cnt || 0) > 0 },
      });
    } catch {
      return NextResponse.json({
        success: true,
        data: { hasUsers: false, tablesReady: false },
      });
    }
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    const dev = await requireDeveloper();

    const existing = await dbQuery<RowDataPacket[]>(
      "SELECT COUNT(*) AS cnt FROM users WHERE is_deleted = 0"
    );
    if (Number(existing[0]?.cnt || 0) > 0) {
      throw new AppError(
        "Initial application users already exist. Manage users via User Management.",
        403,
        "ADMIN_ALREADY_EXISTS"
      );
    }

    const body = await request.json();
    const parsed = bootstrapAdminSchema.parse(body);

    const roleRows = await dbQuery<RowDataPacket[]>(
      "SELECT id FROM roles WHERE name = 'Super Admin' LIMIT 1"
    );
    if (!roleRows[0]) {
      throw new AppError(
        "Roles are not seeded. Initialize database tables first.",
        400,
        "ROLES_MISSING"
      );
    }

    const passwordHash = await hashPassword(parsed.password);
    const res = await dbExecute(
      `INSERT INTO users (full_name, username, password_hash, email, phone_number, role_id, status)
       VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE')`,
      [
        parsed.fullName,
        parsed.username,
        passwordHash,
        parsed.email,
        parsed.phoneNumber || null,
        Number(roleRows[0].id),
      ]
    );

    await logUserActivity({
      userId: res.insertId,
      actorType: "DEVELOPER",
      action: "BOOTSTRAP_SUPER_ADMIN",
      entityType: "user",
      entityId: res.insertId,
      description: `Developer '${dev.username}' provisioned initial Super Admin '${parsed.username}'.`,
      ipAddress: getClientIp(request),
    });

    return NextResponse.json(
      {
        success: true,
        message: "Initial Super Admin user created successfully.",
        data: { id: res.insertId, username: parsed.username },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
