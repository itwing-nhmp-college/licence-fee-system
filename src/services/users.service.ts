import type { RowDataPacket } from "mysql2/promise";
import { hashPassword, logUserActivity } from "@/lib/auth";
import { generateRandomToken, hashToken } from "@/lib/crypto";
import { dbExecute, dbQuery, withTransaction } from "@/lib/db/pool";
import { AppError } from "@/lib/errors";
import type { UserStatus } from "@/lib/types";

export async function listRoles() {
  return dbQuery<RowDataPacket[]>(
    `SELECT id, name, slug, description FROM roles ORDER BY id ASC`
  );
}

export async function listUsers(params: {
  search?: string;
  status?: string;
  roleId?: number | null;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, params.page || 1);
  const pageSize = Math.min(100, Math.max(1, params.pageSize || 20));
  const offset = (page - 1) * pageSize;

  const where: string[] = ["u.is_deleted = 0"];
  const args: unknown[] = [];

  if (params.search && params.search.trim()) {
    const q = `%${params.search.trim()}%`;
    where.push("(u.full_name LIKE ? OR u.username LIKE ? OR u.email LIKE ? OR u.phone_number LIKE ?)");
    args.push(q, q, q, q);
  }

  if (params.status === "ACTIVE" || params.status === "INACTIVE") {
    where.push("u.status = ?");
    args.push(params.status);
  }

  if (params.roleId) {
    where.push("u.role_id = ?");
    args.push(params.roleId);
  }

  const whereSql = where.join(" AND ");

  const countRows = await dbQuery<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM users u WHERE ${whereSql}`,
    args
  );
  const total = Number(countRows[0]?.total || 0);

  const rows = await dbQuery<RowDataPacket[]>(
    `SELECT u.id, u.full_name, u.username, u.email, u.phone_number, u.role_id,
            r.name AS role_name, u.status, u.last_login_at, u.created_at, u.updated_at,
            cb.full_name AS created_by_name, ub.full_name AS updated_by_name,
            (SELECT COUNT(*) FROM fee_transactions ft WHERE ft.entered_by = u.id) AS transaction_count
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     LEFT JOIN users cb ON cb.id = u.created_by
     LEFT JOIN users ub ON ub.id = u.updated_by
     WHERE ${whereSql}
     ORDER BY u.created_at DESC, u.id DESC
     LIMIT ? OFFSET ?`,
    [...args, pageSize, offset]
  );

  return {
    items: rows,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    },
  };
}

export async function getUserDetails(userId: number) {
  const rows = await dbQuery<RowDataPacket[]>(
    `SELECT u.id, u.full_name, u.username, u.email, u.phone_number, u.role_id,
            r.name AS role_name, u.status, u.is_deleted, u.last_login_at,
            u.created_at, u.updated_at,
            cb.full_name AS created_by_name, ub.full_name AS updated_by_name,
            (SELECT COUNT(*) FROM fee_transactions ft WHERE ft.entered_by = u.id AND ft.status = 'ACTIVE') AS active_tx_count,
            (SELECT COALESCE(SUM(ft.fee_amount), 0) FROM fee_transactions ft WHERE ft.entered_by = u.id AND ft.status = 'ACTIVE') AS total_entered_amount
     FROM users u
     INNER JOIN roles r ON r.id = u.role_id
     LEFT JOIN users cb ON cb.id = u.created_by
     LEFT JOIN users ub ON ub.id = u.updated_by
     WHERE u.id = ? AND u.is_deleted = 0
     LIMIT 1`,
    [userId]
  );

  if (!rows[0]) {
    throw new AppError("User not found.", 404, "USER_NOT_FOUND");
  }

  const activityLogs = await dbQuery<RowDataPacket[]>(
    `SELECT id, action, entity_type, entity_id, description, ip_address, created_at
     FROM user_activity_logs
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT 30`,
    [userId]
  );

  const loginHistory = await dbQuery<RowDataPacket[]>(
    `SELECT id, status, failure_reason, ip_address, login_at, logout_at
     FROM login_history
     WHERE user_id = ?
     ORDER BY login_at DESC
     LIMIT 20`,
    [userId]
  );

  return {
    user: rows[0],
    activityLogs,
    loginHistory,
  };
}

export async function createUser(
  input: {
    fullName: string;
    username: string;
    password: string;
    email: string;
    phoneNumber?: string | null;
    roleId: number;
    status: UserStatus;
  },
  actorId: number,
  ipAddress?: string
) {
  const existing = await dbQuery<RowDataPacket[]>(
    "SELECT id FROM users WHERE username = ? AND is_deleted = 0 LIMIT 1",
    [input.username]
  );
  if (existing[0]) {
    throw new AppError("Username is already taken.", 409, "USERNAME_TAKEN");
  }

  const roleRows = await dbQuery<RowDataPacket[]>(
    "SELECT id, name FROM roles WHERE id = ? LIMIT 1",
    [input.roleId]
  );
  if (!roleRows[0]) {
    throw new AppError("Invalid role selected.", 400, "INVALID_ROLE");
  }

  const passwordHash = await hashPassword(input.password);
  const res = await dbExecute(
    `INSERT INTO users
      (full_name, username, password_hash, email, phone_number, role_id, status, created_by, updated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.fullName,
      input.username,
      passwordHash,
      input.email,
      input.phoneNumber || null,
      input.roleId,
      input.status,
      actorId,
      actorId,
    ]
  );

  await logUserActivity({
    userId: actorId,
    action: "CREATE_USER",
    entityType: "user",
    entityId: res.insertId,
    description: `Created user '${input.username}' with role '${roleRows[0].name}'.`,
    ipAddress,
  });

  return res.insertId;
}

export async function updateUser(
  userId: number,
  input: {
    fullName: string;
    username: string;
    email: string;
    phoneNumber?: string | null;
    roleId: number;
    status: UserStatus;
  },
  actorId: number,
  ipAddress?: string
) {
  const targetRows = await dbQuery<RowDataPacket[]>(
    "SELECT id, username, status FROM users WHERE id = ? AND is_deleted = 0 LIMIT 1",
    [userId]
  );
  if (!targetRows[0]) {
    throw new AppError("User not found.", 404, "USER_NOT_FOUND");
  }

  if (userId === actorId && input.status === "INACTIVE") {
    throw new AppError("You cannot deactivate your own active account.", 400, "SELF_DEACTIVATE");
  }

  const dup = await dbQuery<RowDataPacket[]>(
    "SELECT id FROM users WHERE username = ? AND is_deleted = 0 AND id <> ? LIMIT 1",
    [input.username, userId]
  );
  if (dup[0]) {
    throw new AppError("Username is already in use by another user.", 409, "USERNAME_TAKEN");
  }

  await dbExecute(
    `UPDATE users
     SET full_name = ?, username = ?, email = ?, phone_number = ?, role_id = ?, status = ?, updated_by = ?
     WHERE id = ?`,
    [
      input.fullName,
      input.username,
      input.email,
      input.phoneNumber || null,
      input.roleId,
      input.status,
      actorId,
      userId,
    ]
  );

  await logUserActivity({
    userId: actorId,
    action: "UPDATE_USER",
    entityType: "user",
    entityId: userId,
    description: `Updated user '${input.username}' (Status: ${input.status}).`,
    ipAddress,
  });
}

export async function resetUserPasswordByAdmin(
  userId: number,
  newPassword: string,
  actorId: number,
  ipAddress?: string
) {
  const targetRows = await dbQuery<RowDataPacket[]>(
    "SELECT id, username FROM users WHERE id = ? AND is_deleted = 0 LIMIT 1",
    [userId]
  );
  if (!targetRows[0]) {
    throw new AppError("User not found.", 404, "USER_NOT_FOUND");
  }

  const passwordHash = await hashPassword(newPassword);
  await dbExecute(
    "UPDATE users SET password_hash = ?, updated_by = ? WHERE id = ?",
    [passwordHash, actorId, userId]
  );

  await logUserActivity({
    userId: actorId,
    action: "RESET_USER_PASSWORD",
    entityType: "user",
    entityId: userId,
    description: `Admin reset password for user '${targetRows[0].username}'.`,
    ipAddress,
  });
}

export async function generateResetTokenForUser(
  userId: number,
  actorId: number,
  ipAddress?: string
): Promise<{ resetUrlPath: string; expiresMinutes: number }> {
  const targetRows = await dbQuery<RowDataPacket[]>(
    "SELECT id, username, status FROM users WHERE id = ? AND is_deleted = 0 LIMIT 1",
    [userId]
  );
  if (!targetRows[0]) {
    throw new AppError("User not found.", 404, "USER_NOT_FOUND");
  }
  if (targetRows[0].status !== "ACTIVE") {
    throw new AppError("Cannot issue reset link for an inactive user.", 400, "USER_INACTIVE");
  }

  const rawToken = generateRandomToken(24);
  const tokenHash = hashToken(rawToken);
  await dbExecute(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_by_user_id)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE), ?)`,
    [userId, tokenHash, actorId]
  );

  await logUserActivity({
    userId: actorId,
    action: "ISSUE_PASSWORD_RESET_LINK",
    entityType: "user",
    entityId: userId,
    description: `Generated password reset link for user '${targetRows[0].username}'.`,
    ipAddress,
  });

  return {
    resetUrlPath: `/reset-password?token=${rawToken}`,
    expiresMinutes: 30,
  };
}

export async function setUserStatus(
  userId: number,
  status: UserStatus,
  actorId: number,
  ipAddress?: string
) {
  if (userId === actorId && status === "INACTIVE") {
    throw new AppError("You cannot deactivate your own account.", 400, "SELF_DEACTIVATE");
  }

  const rows = await dbQuery<RowDataPacket[]>(
    "SELECT id, username FROM users WHERE id = ? AND is_deleted = 0 LIMIT 1",
    [userId]
  );
  if (!rows[0]) {
    throw new AppError("User not found.", 404, "USER_NOT_FOUND");
  }

  await dbExecute("UPDATE users SET status = ?, updated_by = ? WHERE id = ?", [
    status,
    actorId,
    userId,
  ]);

  await logUserActivity({
    userId: actorId,
    action: status === "ACTIVE" ? "ACTIVATE_USER" : "DEACTIVATE_USER",
    entityType: "user",
    entityId: userId,
    description: `${status === "ACTIVE" ? "Activated" : "Deactivated"} user '${rows[0].username}'.`,
    ipAddress,
  });
}

export async function deleteUser(userId: number, actorId: number, ipAddress?: string) {
  if (userId === actorId) {
    throw new AppError("You cannot delete your own account.", 400, "SELF_DELETE");
  }

  return withTransaction(async (conn) => {
    const [rows] = await conn.query<RowDataPacket[]>(
      "SELECT id, username FROM users WHERE id = ? AND is_deleted = 0 LIMIT 1",
      [userId]
    );
    if (!rows[0]) {
      throw new AppError("User not found.", 404, "USER_NOT_FOUND");
    }

    const [txRows] = await conn.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM fee_transactions WHERE entered_by = ? OR cancelled_by = ?`,
      [userId, userId]
    );
    const hasTransactions = Number(txRows[0]?.cnt || 0) > 0;

    if (hasTransactions) {
      // Soft deletion required to preserve financial records and foreign keys
      await conn.execute(
        `UPDATE users
         SET is_deleted = 1, deleted_marker = id, status = 'INACTIVE', deleted_at = NOW(), deleted_by = ?, updated_by = ?
         WHERE id = ?`,
        [actorId, actorId, userId]
      );
    } else {
      // Also use soft deletion consistently if referenced in logs, or soft delete cleanly
      await conn.execute(
        `UPDATE users
         SET is_deleted = 1, deleted_marker = id, status = 'INACTIVE', deleted_at = NOW(), deleted_by = ?, updated_by = ?
         WHERE id = ?`,
        [actorId, actorId, userId]
      );
    }

    await conn.execute(
      `INSERT INTO user_activity_logs (user_id, actor_type, action, entity_type, entity_id, description, ip_address)
       VALUES (?, 'USER', 'DELETE_USER', 'user', ?, ?, ?)`,
      [
        actorId,
        String(userId),
        `Soft-deleted user '${rows[0].username}' (${hasTransactions ? "has financial transactions" : "no financial transactions"}).`,
        ipAddress ?? null,
      ]
    );

    return { softDeleted: true, hadTransactions: hasTransactions };
  });
}
